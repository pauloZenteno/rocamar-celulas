const pool = require('../config/db');
const fs = require('fs');
const path = require('path');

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
    
    if (!items || items.length === 0) {
        return res.status(400).json({ error: 'El carrito está vacío' });
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const totalVenta = items.reduce((sum, item) => sum + (item.cantidad * item.precio_unitario), 0);

        const resCaja = await client.query(
            `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) 
             VALUES ($1, $2, $3, $4) RETURNING id`,
            ['venta_merch', totalVenta, metodo_pago || 'efectivo', descripcion || 'Venta de Mostrador']
        );
        const transaccionId = resCaja.rows[0].id;

        for (const item of items) {
            await client.query(
                `INSERT INTO detalles_venta (transaccion_id, producto_id, cantidad, precio_unitario) 
                 VALUES ($1, $2, $3, $4)`,
                [transaccionId, item.producto_id, item.cantidad, item.precio_unitario]
            );

            await client.query(
                `UPDATE productos SET stock_disponible = stock_disponible - $1 WHERE id = $2`,
                [item.cantidad, item.producto_id]
            );
        }

        await client.query('COMMIT');
        res.status(201).json({ message: 'Venta registrada exitosamente', transaccion_id: transaccionId });

    } catch (error) {
        await client.query('ROLLBACK');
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
    const { ajustes } = req.body; 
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

        await client.query(
            `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) 
             VALUES ($1, $2, $3, $4)`,
            ['compra_stock', -Math.abs(costo_total), 'transferencia', descripcion || 'Pago a Proveedor (Nueva Mercancía)']
        );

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

// 6. Cierre de Stand (Corte de Caja Masivo con Diseño Limpio)
exports.registrarCorteCaja = async (req, res) => {
    const { nombre_stand, ventas } = req.body;
    if (!ventas || ventas.length === 0) return res.status(400).json({ error: 'El stand no tiene ventas' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Calcular el Total Global del Stand (Solo cobrado, lo pendiente va aparte si quieres, o todo junto)
        // Para mantenerlo limpio, registraremos TODO el valor del stand en un solo movimiento.
        let totalStand = 0;
        ventas.forEach(v => totalStand += (v.cantidad * v.precio_unitario));

        // 2. Insertar UN SOLO registro maestro en el Flujo de Caja
        const resCaja = await client.query(
            `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) 
             VALUES ($1, $2, $3, $4) RETURNING id`,
            ['venta_merch', totalStand, 'mixto', nombre_stand] // El nombre del stand queda limpio
        );
        
        const transaccionId = resCaja.rows[0].id;

        // 3. Insertar el desglose en detalles_venta y descontar stock
        for (const v of ventas) {
            const estadoPago = v.pago === 'No' ? 'PENDIENTE' : 'PAGADO';
            const notaFinal = v.nota ? `${estadoPago} | ${v.nota}` : estadoPago;

            await client.query(
                `INSERT INTO detalles_venta (transaccion_id, producto_id, cantidad, precio_unitario, costo_unitario, notas_detalle) 
                 SELECT $1, $2, $3, $4, precio_compra, $5 
                 FROM productos WHERE id = $2`,
                [transaccionId, v.producto_id, v.cantidad, v.precio_unitario, notaFinal]
            );

            await client.query(
                `UPDATE productos SET stock_disponible = stock_disponible - $1 WHERE id = $2`,
                [v.cantidad, v.producto_id]
            );
            
            // Si el pago es pendiente, también creamos un registro separado en flujo_caja solo para rastrear la deuda
            if(v.pago === 'No') {
                const totalDeuda = v.cantidad * v.precio_unitario;
                await client.query(
                    `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) 
                     VALUES ($1, $2, $3, $4)`,
                    ['deuda_merch', totalDeuda, 'pendiente', `[Deuda - ${nombre_stand}] ${v.nombre} (${v.talla}) | ${v.nota}`]
                );
            }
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

// 9. Crear un Nuevo Diseño en el Inventario (Con Subida de Imagen)
exports.crearDiseno = async (req, res) => {
    const { nombre, tipo, precio_venta, precio_compra, tallas, imagenBase64 } = req.body;
    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');

        // 1. Guardar la imagen física en la carpeta img/
        if (imagenBase64) {
            // Quitamos la cabecera de Base64 para quedarnos solo con los datos
            const base64Data = imagenBase64.replace(/^data:image\/png;base64,/, "");
            const nombreImagen = nombre.replace(/\s+/g, '') + '.png';
            
            // Subimos 2 niveles desde controllers (backend/controllers -> backend -> raíz -> frontend/img)
            const imagePath = path.join(__dirname, '../../frontend/img', nombreImagen);
            
            // Escribimos el archivo en el disco duro
            fs.writeFileSync(imagePath, base64Data, 'base64');
        }

        // 2. Insertar las 4 tallas en la Base de Datos
        const tallasNombres = ['S', 'M', 'L', 'XL'];
        for (const t of tallasNombres) {
            const stockInicial = tallas[t] || 0;
            await client.query(
                `INSERT INTO productos (nombre, talla_color, precio_actual, precio_compra, tipo, stock_disponible) 
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [nombre, t, precio_venta, precio_compra, tipo, stockInicial]
            );
        }
        
        await client.query('COMMIT');
        res.status(201).json({ message: 'Diseño e imagen guardados exitosamente' });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error al crear diseño:', error);
        res.status(500).json({ error: 'Error al registrar el nuevo diseño' });
    } finally {
        client.release();
    }
};

// 10. Editar Detalles de un Diseño (Nombre, Precios, Tipo)
exports.editarDiseno = async (req, res) => {
    const { nombre_original } = req.params;
    const { nombre_nuevo, tipo, precio_venta, precio_compra } = req.body;
    
    try {
        await pool.query(
            `UPDATE productos 
             SET nombre = $1, tipo = $2, precio_actual = $3, precio_compra = $4 
             WHERE nombre = $5`,
            [nombre_nuevo, tipo, precio_venta, precio_compra, nombre_original]
        );
        res.json({ message: 'Diseño actualizado exitosamente' });
    } catch (error) {
        console.error('Error al editar diseño:', error);
        res.status(500).json({ error: 'Error al actualizar el diseño' });
    }
};

// 11. Obtener detalles de una transacción específica (Para el acordeón)
exports.getDetallesTransaccion = async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query(
            `SELECT d.cantidad, d.precio_unitario, d.notas_detalle, p.nombre, p.talla_color 
             FROM detalles_venta d 
             JOIN productos p ON d.producto_id = p.id 
             WHERE d.transaccion_id = $1`,
            [id]
        );
        res.json(result.rows);
    } catch (error) {
        console.error('Error al obtener detalles:', error);
        res.status(500).json({ error: 'Error interno' });
    }
};