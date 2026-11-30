const pool = require('../config/db');

// Función 1: Obtener todas las células y calcular el progreso (La que ya tenías)
const obtenerCelulas = async (req, res) => {
    try {
        const query = `
            SELECT 
                c.id AS celula_id,
                c.periodo_formacion,
                a.nombre,
                a.apellido,
                COUNT(r.id)::int AS total_reuniones,
                (COUNT(r.id)::int / 5) AS premios,
                (COUNT(r.id)::int % 5) AS avance
            FROM celulas c
            JOIN auxiliares a ON c.auxiliar_id = a.id
            LEFT JOIN reuniones r ON c.id = r.celula_id
            GROUP BY c.id, a.nombre, a.apellido, c.periodo_formacion
            ORDER BY a.nombre ASC;
        `;
        
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ error: 'Error al obtener las células' });
    }
};

// Función 2: Crear una nueva célula (Con reunión opcional inicial)
const crearCelulaConReunion = async (req, res) => {
    const { auxiliar_id, periodo_formacion, fecha } = req.body;

    if (!auxiliar_id || !periodo_formacion) {
        return res.status(400).json({ error: 'Faltan datos obligatorios' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Crear la célula
        const celulaResult = await client.query(
            'INSERT INTO celulas (auxiliar_id, periodo_formacion) VALUES ($1, $2) RETURNING *',
            [auxiliar_id, periodo_formacion]
        );
        const nuevaCelula = celulaResult.rows[0];

        // 2. Registrar automáticamente la primera reunión (SOLO SI SE ENVIÓ UNA FECHA)
        if (fecha) {
            await client.query(
                'INSERT INTO reuniones (celula_id, fecha) VALUES ($1, $2)',
                [nuevaCelula.id, fecha]
            );
        }

        await client.query('COMMIT');
        res.status(201).json({ mensaje: 'Célula creada exitosamente', celula: nuevaCelula });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error(error.message);
        res.status(500).json({ error: 'Error al crear la célula' });
    } finally {
        client.release();
    }
};

// Exportamos ambas funciones para poder usarlas en las rutas
module.exports = { obtenerCelulas, crearCelulaConReunion };