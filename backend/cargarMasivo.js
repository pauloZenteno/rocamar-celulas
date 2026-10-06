const fs = require('fs');
const csv = require('csv-parser');
const pool = require('./config/db');

async function cargarDatos() {
    const resultados = [];
    
    // Leemos el archivo CSV
    fs.createReadStream('auxiliares.csv')
        .pipe(csv())
        .on('data', (data) => resultados.push(data))
        .on('end', async () => {
            console.log(`Se encontraron ${resultados.length} auxiliares. Insertando...`);
            
            try {
                // Iniciamos la inserción uno por uno
                for (const fila of resultados) {
                    await pool.query(
                        'INSERT INTO auxiliares (nombre, apellido, usuario) VALUES ($1, $2, $3) ON CONFLICT (usuario) DO NOTHING',
                        [fila.nombre, fila.apellido, fila.usuario]
                    );
                }
                console.log('¡Carga masiva completada con éxito!');
            } catch (error) {
                console.error('Error al insertar:', error.message);
            } finally {
                process.exit();
            }
        });
}

cargarDatos();