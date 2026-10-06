const fs = require('fs');
const pool = require('./config/db'); // Usamos tu conexión a la BD existente

async function migrarInformacion() {
    const client = await pool.connect();
    
    try {
        await client.query('BEGIN'); // Iniciamos transacción segura
        
        console.log("Leyendo archivo JSON...");
        const rawData = JSON.parse(fs.readFileSync('backup_rocamerch.json', 'utf8'));
        const productosAntiguos = JSON.parse(rawData.rocamerch_products_v1);
        const ventasAntiguas = JSON.parse(rawData.rocamerch_sales_events_v1);
        
        // Diccionario en memoria para relacionar el viejo ID+Talla con el nuevo ID de SQL
        const mapaProductos = {}; 

        console.log("1. Migrando Catálogo e Inventario...");
        for (const prod of productosAntiguos) {
            for (const [talla, stock] of Object.entries(prod.sizes)) {
                // Solo migramos las tallas que alguna vez existieron o tienen stock/ventas
                const res = await client.query(
                    `INSERT INTO productos (nombre, talla_color, precio_actual, stock_disponible) 
                     VALUES ($1, $2, $3, $4) RETURNING id`,
                    [prod.name, talla, prod.price, stock]
                );
                // Guardamos la relación: ej. "p_mtawhpvp_0d0gg0_M" -> id 5 en SQL
                mapaProductos[`${prod.id}_${talla}`] = res.rows[0].id;
            }
        }
        console.log("¡Productos migrados exitosamente!");

        console.log("2. Migrando Flujo de Caja y Detalles de Venta...");
        for (const evento of ventasAntiguas) {
            // Convertimos el timestamp viejo a fecha SQL
            const fechaVenta = new Date(evento.date).toISOString();
            
            // Registramos el ingreso en flujo_caja
            const resVenta = await client.query(
                `INSERT INTO flujo_caja (tipo_transaccion, monto, metodo_pago, descripcion, fecha) 
                 VALUES ($1, $2, $3, $4, $5) RETURNING id`,
                ['venta_merch', evento.totalRevenue, 'efectivo', evento.eventName, fechaVenta]
            );
            
            const transaccionId = resVenta.rows[0].id;

            // Registramos cada artículo vendido en detalles_venta
            for (const item of evento.items) {
                const nuevoProductoId = mapaProductos[`${item.pId}_${item.size}`];
                
                if(nuevoProductoId) {
                    await client.query(
                        `INSERT INTO detalles_venta (transaccion_id, producto_id, cantidad, precio_unitario) 
                         VALUES ($1, $2, $3, $4)`,
                        [transaccionId, nuevoProductoId, item.qty, item.price]
                    );
                }
            }
        }
        console.log("¡Historial de ventas y flujo de caja migrado exitosamente!");

        await client.query('COMMIT');
        console.log("Migración completada al 100%. Ya puedes borrar el JSON.");
        
    } catch (error) {
        await client.query('ROLLBACK');
        console.error("Error durante la migración, se han revertido los cambios:", error);
    } finally {
        client.release();
        process.exit();
    }
}

migrarInformacion();