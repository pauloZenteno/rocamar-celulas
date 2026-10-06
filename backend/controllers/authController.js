const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const login = async (req, res) => {
    const { usuario, password } = req.body;

    try {
        // 1. Buscar al usuario en la base de datos
        const userResult = await pool.query('SELECT * FROM auxiliares WHERE usuario = $1', [usuario]);
        
        if (userResult.rows.length === 0) {
            return res.status(401).json({ error: 'Usuario no encontrado' });
        }

        const user = userResult.rows[0];

        // 2. Verificar que tenga permisos de administrador
        if (!user.es_super_admin) {
            return res.status(403).json({ error: 'Acceso denegado. No eres jefe de mesa.' });
        }

        // 3. Comparar contraseñas
        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            return res.status(401).json({ error: 'Contraseña incorrecta' });
        }

        // 4. Generar el Token (JWT)
        const token = jwt.sign(
            { id: user.id, usuario: user.usuario, es_super_admin: user.es_super_admin },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        res.json({ token, nombre: user.nombre, apellido: user.apellido });

    } catch (error) {
        console.error(error.message);
        res.status(500).json({ error: 'Error en el servidor' });
    }
};

module.exports = { login };