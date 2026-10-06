const pool = require('../config/db');

// 1. Obtener catálogo e inventario
exports.getProductos = async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM productos ORDER BY nombre, talla_color');
        res.json(result.rows);
    } catch (error) {
        console.error('Error al obtener productos:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
};

// 2. Registrar una nueva venta (Transacción Segura)
exports.registrarVenta = async (req, res) => {
    const { items, metodo_pago, descripcion } = req.body;
    
    // items debe ser un array: [{ producto_id: 1, cantidad: 2, precio_unitario: 250 }, ...]
    if (!items || items.length === 0) {
        return res.status(400).json({ error: 'El carrito está vacío' });
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN'); // Iniciar transacción

        // A. Calcular el total de la venta
        const totalVenta = items.reduce((sum, item) => sum + (item.cantidad * item.precio_unitario), 0);

        // B. Registrar el ingreso en flujo_caja
        const resCaja = await client.query(
            `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) 
             VALUES ($1, $2, $3, $4) RETURNING id`,
            ['venta_merch', totalVenta, metodo_pago || 'efectivo', descripcion || 'Venta de Mostrador']
        );
        const transaccionId = resCaja.rows[0].id;

        // C. Registrar detalles y descontar stock
        for (const item of items) {
            // Insertar detalle
            await client.query(
                `INSERT INTO detalles_venta (transaccion_id, producto_id, cantidad, precio_unitario) 
                 VALUES ($1, $2, $3, $4)`,
                [transaccionId, item.producto_id, item.cantidad, item.precio_unitario]
            );

            // Descontar inventario
            await client.query(
                `UPDATE productos SET stock_disponible = stock_disponible - $1 WHERE id = $2`,
                [item.cantidad, item.producto_id]
            );
        }

        await client.query('COMMIT'); // Confirmar transacción
        res.status(201).json({ message: 'Venta registrada exitosamente', transaccion_id: transaccionId });

    } catch (error) {
        await client.query('ROLLBACK'); // Revertir todo en caso de error
        console.error('Error al procesar la venta:', error);
        res.status(500).json({ error: 'Error procesando la transacción' });
    } finally {
        client.release();
    }
};

// 3. Obtener el historial de la caja
exports.getFlujoCaja = async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM flujo_caja ORDER BY fecha DESC');
        res.json(result.rows);
    } catch (error) {
        console.error('Error al obtener el flujo de caja:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
};

// 4. Ajustar stock manualmente (Edición por corrección, no afecta dinero)
exports.ajustarStock = async (req, res) => {
    const { ajustes } = req.body; // Espera un array: [{ id: 1, nuevo_stock: 10 }, ...]
    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');
        for (const ajuste of ajustes) {
            await client.query(
                'UPDATE productos SET stock_disponible = $1 WHERE id = $2',
                [ajuste.nuevo_stock, ajuste.id]
            );
        }
        await client.query('COMMIT');
        res.json({ message: 'Inventario actualizado correctamente' });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error al editar stock:', error);
        res.status(500).json({ error: 'Error interno al actualizar inventario' });
    } finally {
        client.release();
    }
};

// 5. Registrar Compra de Nueva Mercancía (Aumenta stock, Resta dinero)
exports.registrarCompra = async (req, res) => {
    const { items, costo_total, descripcion } = req.body;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // A. Registrar el EGRESO en el flujo de caja (el monto se guarda en NEGATIVO)
        await client.query(
            `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) 
             VALUES ($1, $2, $3, $4)`,
            ['compra_stock', -Math.abs(costo_total), 'transferencia', descripcion || 'Pago a Proveedor (Nueva Mercancía)']
        );

        // B. Sumar el nuevo stock a los productos existentes
        for (const item of items) {
            if (item.cantidad_agregada > 0) {
                await client.query(
                    `UPDATE productos SET stock_disponible = stock_disponible + $1 WHERE id = $2`,
                    [item.cantidad_agregada, item.id]
                );
            }
        }

        await client.query('COMMIT');
        res.status(201).json({ message: 'Compra registrada y stock sumado exitosamente' });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error al registrar compra:', error);
        res.status(500).json({ error: 'Error al procesar la compra a proveedor' });
    } finally {
        client.release();
    }
};

// 6. Cierre de Stand (Corte de Caja Masivo)
exports.registrarCorteCaja = async (req, res) => {
    const { nombre_stand, ventas } = req.body;
    if (!ventas || ventas.length === 0) return res.status(400).json({ error: 'El stand no tiene ventas' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        for (const v of ventas) {
            const total = v.cantidad * v.precio_unitario;
            
            // Construimos la descripción exacta para el flujo de caja
            const estadoPago = v.pago === 'No' ? 'PENDIENTE' : 'PAGADO';
            const notaStr = v.nota ? ` | Nota: ${v.nota}` : '';
            const desc = `[Stand: ${nombre_stand}] ${v.nombre} (${v.talla}) - ${estadoPago}${notaStr}`;
            
            // Si no pagó, el método de pago se registra como pendiente
            const metodo = v.pago === 'No' ? 'pendiente' : v.metodo_pago;

            // Insertar en Flujo de Caja
            const resCaja = await client.query(
                `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) VALUES ($1, $2, $3, $4) RETURNING id`,
                ['venta_merch', total, metodo, desc]
            );

            // Insertar Detalles
            await client.query(
                `INSERT INTO detalles_venta (transaccion_id, producto_id, cantidad, precio_unitario) VALUES ($1, $2, $3, $4)`,
                [resCaja.rows[0].id, v.producto_id, v.cantidad, v.precio_unitario]
            );

            // Descontar Inventario Real
            await client.query(
                `UPDATE productos SET stock_disponible = stock_disponible - $1 WHERE id = $2`,
                [v.cantidad, v.producto_id]
            );
        }

        await client.query('COMMIT');
        res.status(201).json({ message: 'Corte de caja registrado exitosamente' });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error en corte de caja:', error);
        res.status(500).json({ error: 'Error procesando el cierre del stand' });
    } finally {
        client.release();
    }
};

// 7. Obtener Cuentas por Cobrar (Pagos Pendientes)
exports.getPendientes = async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM flujo_caja WHERE metodo_pago = 'pendiente' ORDER BY fecha DESC");
        res.json(result.rows);
    } catch (error) {
        console.error('Error al obtener pendientes:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
};

// 8. Saldar una cuenta pendiente
exports.pagarPendiente = async (req, res) => {
    const { id } = req.params;
    const { metodo_pago } = req.body;
    try {
        // Actualizamos el método de pago y cambiamos la etiqueta de PENDIENTE a PAGADO en la descripción
        await pool.query(
            `UPDATE flujo_caja 
             SET metodo_pago = $1, 
                 descripcion = REPLACE(descripcion, '- PENDIENTE', '- PAGADO (Saldado)') 
             WHERE id = $2`,
            [metodo_pago, id]
        );
        res.json({ message: 'Deuda saldada correctamente' });
    } catch (error) {
        console.error('Error al saldar pendiente:', error);
        res.status(500).json({ error: 'Error al actualizar el pago' });
    }
};