const jwt = require('jsonwebtoken');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  try {
    const verified = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret_key_change_me');
    
    // LOG THIS TO YOUR TERMINAL to see what is inside the token
    console.log("Decoded Token Payload:", verified); 

    req.user = verified; 
    
    // Optional: If verified.userId is undefined, maybe it was saved as 'id'?
    // req.userId = verified.userId || verified.id; 

    next(); 
  } catch (err) {
    console.error("JWT Verification Error:", err.message);
    res.status(403).json({ error: 'Invalid or expired token' });
  }
};

module.exports = authenticateToken;