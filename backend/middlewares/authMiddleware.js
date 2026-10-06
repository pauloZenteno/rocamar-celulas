const jwt = require('jsonwebtoken');

const verificarToken = (req, res, next) => {
    // 1. Obtener el token de los headers (normalmente viene como "Bearer <token>")
    const authHeader = req.header('Authorization');
    
    if (!authHeader) {
        return res.status(401).json({ error: 'Acceso denegado. No hay token de autenticación.' });
    }

    // 2. Extraer solo el token (separar la palabra "Bearer")
    const token = authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Formato de token inválido.' });
    }

    try {
        // 3. Verificar si el token es válido y no ha expirado
        const verificado = jwt.verify(token, process.env.JWT_SECRET);
        
        // 4. Guardar los datos del usuario en la petición para usarlos después
        req.user = verificado;

        // 5. Validar que tenga el rol de jefe de mesa (super_admin)
        if (!req.user.es_super_admin) {
            return res.status(403).json({ error: 'No tienes permisos de administrador.' });
        }

        // 6. Si todo está bien, dejarlo pasar a la siguiente ruta
        next();
    } catch (error) {
        res.status(401).json({ error: 'Token inválido o expirado.' });
    }
};

module.exports = { verificarToken };