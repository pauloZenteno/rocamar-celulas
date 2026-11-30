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

// 6. Cierre de Stand (Contabilidad Perfecta Separada)
exports.registrarCorteCaja = async (req, res) => {
    const { nombre_stand, ventas } = req.body;
    if (!ventas || ventas.length === 0) return res.status(400).json({ error: 'El stand no tiene ventas' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Separamos las ventas para crear registros maestros exactos
        const ventasEfectivo = ventas.filter(v => v.pago === 'Sí' && v.metodo_pago === 'efectivo');
        const ventasTransf = ventas.filter(v => v.pago === 'Sí' && (v.metodo_pago === 'transferencia' || v.metodo_pago === 'tarjeta'));
        const ventasPendientes = ventas.filter(v => v.pago === 'No');

        // Función interna para registrar bloques consolidados
        const registrarBloque = async (listaVentas, metodo, sufijoDesc) => {
            if (listaVentas.length === 0) return;
            
            const total = listaVentas.reduce((sum, v) => sum + (v.cantidad * v.precio_unitario), 0);
            
            const resCaja = await client.query(
                `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) 
                 VALUES ($1, $2, $3, $4) RETURNING id`,
                ['venta_merch', total, metodo, `[Stand: ${nombre_stand}]${sufijoDesc}`]
            );
            const transaccionId = resCaja.rows[0].id;

            for (const v of listaVentas) {
                const notaFinal = v.nota ? `PAGADO | ${v.nota}` : 'PAGADO';
                await client.query(
                    `INSERT INTO detalles_venta (transaccion_id, producto_id, cantidad, precio_unitario, costo_unitario, notas_detalle) 
                     SELECT $1, $2, $3, $4, precio_compra, $5 FROM productos WHERE id = $2`,
                    [transaccionId, v.producto_id, v.cantidad, v.precio_unitario, notaFinal]
                );
                await client.query(`UPDATE productos SET stock_disponible = stock_disponible - $1 WHERE id = $2`, [v.cantidad, v.producto_id]);
            }
        };

        // Guardamos los bloques (Efectivo y Transferencia sumarán exactamente en tus tarjetas)
        await registrarBloque(ventasEfectivo, 'efectivo', ' - Ingresos en Efectivo');
        await registrarBloque(ventasTransf, 'transferencia', ' - Ingresos por Transferencia');

        // Las deudas se guardan independientes para Cuentas por Cobrar
        for (const v of ventasPendientes) {
            const totalDeuda = v.cantidad * v.precio_unitario;
            await client.query(
                `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) 
                 VALUES ($1, $2, $3, $4)`,
                ['deuda_merch', totalDeuda, 'pendiente', `[Deuda - ${nombre_stand}] ${v.nombre} (${v.talla}) | ${v.nota}`]
            );
            await client.query(`UPDATE productos SET stock_disponible = stock_disponible - $1 WHERE id = $2`, [v.cantidad, v.producto_id]);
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

        if (imagenBase64) {
            const base64Data = imagenBase64.replace(/^data:image\/png;base64,/, "");
            const nombreImagen = nombre.replace(/\s+/g, '') + '.png';
            const imagePath = path.join(__dirname, '../../frontend/img', nombreImagen);
            fs.writeFileSync(imagePath, base64Data, 'base64');
        }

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

// 12. Registrar Movimiento Manual (Gastos, Donaciones, Ingresos Extra y Traspasos)
exports.registrarMovimientoManual = async (req, res) => {
    const { tipo, monto, metodo, descripcion } = req.body;
    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');
        
        if (tipo === 'traspaso_banco') {
            // Saco efectivo de la caja física, lo meto a transferencia
            await client.query(`INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) VALUES ($1, $2, $3, $4)`,
                ['traspaso', -Math.abs(monto), 'efectivo', `[Traspaso a Banco] ${descripcion}`]);
            await client.query(`INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) VALUES ($1, $2, $3, $4)`,
                ['traspaso', Math.abs(monto), 'transferencia', `[Depósito de Caja] ${descripcion}`]);
        } else if (tipo === 'traspaso_efectivo') {
            // Saco transferencia del banco, lo meto a la caja física
            await client.query(`INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) VALUES ($1, $2, $3, $4)`,
                ['traspaso', -Math.abs(monto), 'transferencia', `[Retiro de Banco] ${descripcion}`]);
            await client.query(`INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) VALUES ($1, $2, $3, $4)`,
                ['traspaso', Math.abs(monto), 'efectivo', `[Ingreso a Caja Física] ${descripcion}`]);
        } else {
            // Gasto o Ingreso Normal
            const valorFinal = tipo === 'gasto' ? -Math.abs(monto) : Math.abs(monto);
            const tipoTransaccion = tipo === 'gasto' ? 'gasto_evento' : 'ingreso_extra';
            await client.query(
                `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion) VALUES ($1, $2, $3, $4)`,
                [tipoTransaccion, valorFinal, metodo, descripcion]
            );
        }
        
        await client.query('COMMIT');
        res.status(201).json({ message: 'Movimiento registrado correctamente' });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error al registrar movimiento:', error);
        res.status(500).json({ error: 'Error al registrar el movimiento' });
    } finally {
        client.release();
    }
};