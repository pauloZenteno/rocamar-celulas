const { Pool } = require('pg');
require('dotenv').config({ path: '../.env' }); // Sube un nivel si tu .env está en la raíz

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
});

// Comprobar la conexión inicial
pool.connect((err, client, release) => {
    if (err) {
        return console.error('Error al conectar con PostgreSQL:', err.stack);
    }
    console.log('Conexión exitosa a la base de datos rocamar_db');
    release();
});

module.exports = pool;