const express = require("express");
const bodyParser = require("body-parser");
const sqlite3 = require("sqlite3").verbose();
const faceapi = require("face-api.js");
const canvas = require("canvas");
const path = require("path");
const fs = require("fs");

const { Canvas, Image, ImageData } = canvas;
faceapi.env.monkeyPatch({ Canvas, Image, ImageData });

const app = express();
app.use(bodyParser.json({ limit: "10mb" }));
app.use(bodyParser.urlencoded({ extended: true }));

const photosDir = path.join(__dirname, "static", "fotos");
if (!fs.existsSync(photosDir)) {
  fs.mkdirSync(photosDir, { recursive: true });
  console.log("✅ Carpeta static/fotos creada");
}

// =====================================================
// ✅ SESIONES SIMPLES (sin dependencias extra)
// =====================================================
const sessions = {}; // Almacena sesiones en memoria

// Middleware para manejar sesiones
app.use((req, res, next) => {
  const sessionId = req.headers['x-session-id'];
  if (sessionId && sessions[sessionId]) {
    req.session = sessions[sessionId];
  }
  next();
});

// =====================================================
// ✅ BASE DE DATOS
// =====================================================
const db = new sqlite3.Database("./faces.db");

// Tabla de usuarios (NUEVA)
db.run(`CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT DEFAULT 'user',
  permissions TEXT DEFAULT ''
)`);

// Tabla de personas

db.run(`CREATE TABLE IF NOT EXISTS persons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  dni TEXT,
  manzana TEXT,
  lote TEXT,
  duplex TEXT,
  photo TEXT,
  photo_path TEXT,
  descriptor BLOB
)`);

// Tabla de logs de acceso
db.run(`CREATE TABLE IF NOT EXISTS access_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  success INTEGER,
  distance REAL,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

// ✅ Crear usuario admin por defecto
db.get("SELECT * FROM users WHERE username = 'admin'", (err, row) => {
  if (!row) {
    db.run(
      "INSERT INTO users (username, password, role, permissions) VALUES (?, ?, ?, ?)",
      ["admin", "admin123", "admin", "persons,validate,reports,admin"],
      () => console.log("✅ Usuario admin creado: admin/admin123")
    );
  }
});

// =====================================================
// ✅ CARGAR MODELOS FACE-API
// =====================================================
const MODELS_PATH = path.join(__dirname, "frontend/models");
async function loadModels() {
  await faceapi.nets.ssdMobilenetv1.loadFromDisk(MODELS_PATH);
  await faceapi.nets.faceLandmark68Net.loadFromDisk(MODELS_PATH);
  await faceapi.nets.faceRecognitionNet.loadFromDisk(MODELS_PATH);
  console.log("✅ Modelos cargados correctamente");
}
loadModels();

// =====================================================
// ✅ MIDDLEWARE DE AUTENTICACIÓN
// =====================================================
function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: "No autenticado" });
  }
  next();
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ error: "No autenticado" });
    }
    
    // Admin tiene todos los permisos
    if (req.session.role === 'admin') {
      return next();
    }
    
    const userPermissions = req.session.permissions || '';
    if (!userPermissions.includes(permission)) {
      return res.status(403).json({ error: "Sin permisos" });
    }
    next();
  };
}

// =====================================================
// ✅ ENDPOINTS DE AUTENTICACIÓN
// =====================================================

// Login
app.post("/api/login", (req, res) => {
  const { username, password } = req.body;
  
  db.get(
    "SELECT * FROM users WHERE username = ? AND password = ?",
    [username, password],
    (err, user) => {
      if (err || !user) {
        return res.status(401).json({ error: "Credenciales inválidas" });
      }
      
      // Crear sesión
      const sessionId = Date.now().toString() + Math.random().toString(36);
      sessions[sessionId] = {
        userId: user.id,
        username: user.username,
        role: user.role,
        permissions: user.permissions
      };
      
      res.json({
        success: true,
        sessionId: sessionId,
        user: {
          username: user.username,
          role: user.role,
          permissions: user.permissions
        }
      });
    }
  );
});

// Logout
app.post("/api/logout", (req, res) => {
  const sessionId = req.headers['x-session-id'];
  if (sessionId) {
    delete sessions[sessionId];
  }
  res.json({ success: true });
});

// Verificar sesión
app.get("/api/check-session", (req, res) => {
  if (req.session && req.session.userId) {
    res.json({
      authenticated: true,
      user: {
        username: req.session.username,
        role: req.session.role,
        permissions: req.session.permissions
      }
    });
  } else {
    res.json({ authenticated: false });
  }
});

// =====================================================
// ✅ ENDPOINTS DE USUARIOS (Admin)
// =====================================================

// Listar usuarios
app.get("/api/users", requireAuth, requirePermission('admin'), (req, res) => {
  db.all("SELECT id, username, role, permissions FROM users", (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Crear usuario
app.post("/api/users", requireAuth, requirePermission('admin'), (req, res) => {
  const { username, password, role, permissions } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: "Username y password requeridos" });
  }
  
  db.run(
    "INSERT INTO users (username, password, role, permissions) VALUES (?, ?, ?, ?)",
    [username, password, role || 'user', permissions || ''],
    function(err) {
      if (err) {
        if (err.message.includes('UNIQUE')) {
          return res.status(400).json({ error: "Usuario ya existe" });
        }
        return res.status(500).json({ error: err.message });
      }
      res.json({ success: true, id: this.lastID });
    }
  );
});

// Eliminar usuario
app.delete("/api/users/:id", requireAuth, requirePermission('admin'), (req, res) => {
  const id = req.params.id;
  
  // No permitir eliminar al admin principal
  if (id == 1) {
    return res.status(400).json({ error: "No se puede eliminar el usuario admin principal" });
  }
  
  db.run("DELETE FROM users WHERE id = ?", [id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// Actualizar permisos de usuario
app.put("/api/users/:id", requireAuth, requirePermission('admin'), (req, res) => {
  const id = req.params.id;
  const { permissions, role } = req.body;
  
  db.run(
    "UPDATE users SET permissions = ?, role = ? WHERE id = ?",
    [permissions, role, id],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

// Cambiar contraseña de usuario
app.put("/api/users/:id/password", requireAuth, requirePermission('admin'), (req, res) => {
  const id = req.params.id;
  const { password } = req.body;
  
  if (!password || password.length < 4) {
    return res.status(400).json({ error: "La contraseña debe tener al menos 4 caracteres" });
  }
  
  db.run(
    "UPDATE users SET password = ? WHERE id = ?",
    [password, id],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

// =====================================================
// ✅ ENDPOINTS CRUD PERSONAS (con auth)
// =====================================================

// Listar personas
app.get("/persons", requireAuth, requirePermission('persons'), (req, res) => {
  db.all("SELECT * FROM persons", (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Registrar persona
// Registrar persona
app.post("/persons", requireAuth, requirePermission('persons'), async (req, res) => {
  try {
    const { name, dni, manzana, lote, duplex, photo, embedding } = req.body;
    
    if (!name || !dni || !photo || !embedding) {
      return res.status(400).json({ error: "Datos incompletos (nombre, DNI, foto y embedding requeridos)" });
    }

    // Guardar foto en el servidor
    const photoFileName = `${dni}_${name.replace(/\s+/g, '_')}.jpg`;
    const photoPath = path.join(photosDir, photoFileName);
    
    // Extraer data base64 y guardar
    const base64Data = photo.replace(/^data:image\/\w+;base64,/, "");
    fs.writeFileSync(photoPath, base64Data, 'base64');
    
    const descriptorBuffer = Buffer.from(new Float32Array(embedding).buffer);

    db.run(
      "INSERT INTO persons (name, dni, manzana, lote, duplex, photo, photo_path, descriptor) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [name, dni, manzana || '', lote || '', duplex || '', photo, `/static/fotos/${photoFileName}`, descriptorBuffer],
      function (err) {
        if (err) {
          console.error("Error al guardar persona:", err);
          return res.status(500).json({ error: err.message });
        }
        console.log(`✅ Foto guardada: ${photoFileName}`);
        res.json({ success: true, id: this.lastID, photoPath: `/static/fotos/${photoFileName}` });
      }
    );
  } catch (err) {
    console.error("Error en POST /persons:", err);
    res.status(500).json({ error: "Error interno al registrar persona" });
  }
});

// Eliminar persona
app.delete("/persons/:id", requireAuth, requirePermission('persons'), (req, res) => {
  const id = req.params.id;
  db.run("DELETE FROM persons WHERE id = ?", [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// =====================================================
// ✅ VALIDACIÓN FACIAL (con auth)
// =====================================================
function euclideanDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}

app.post("/validate", requireAuth, requirePermission('validate'), async (req, res) => {
  try {
    const { image } = req.body;
    const img = await canvas.loadImage(Buffer.from(image.split(",")[1], "base64"));
    const detections = await faceapi
      .detectSingleFace(img)
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!detections) {
      return res.json({ success: false, message: "No se detectó rostro" });
    }

    db.all("SELECT * FROM persons", (err, rows) => {
      if (err) return res.status(500).json({ error: "Error de base de datos" });

      let bestMatch = null;
      let bestDistance = 999;

      for (let row of rows) {
        const descriptor = new Float32Array(
          row.descriptor.buffer,
          row.descriptor.byteOffset,
          row.descriptor.byteLength / Float32Array.BYTES_PER_ELEMENT
        );
        const distance = euclideanDistance(detections.descriptor, descriptor);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestMatch = row;
        }
      }

      const success = bestDistance < 0.6;
      const name = success ? bestMatch.name : "Desconocido";

      db.run(
        "INSERT INTO access_log (name, success, distance) VALUES (?, ?, ?)",
        [name, success ? 1 : 0, bestDistance.toFixed(3)],
        (err2) => {
          if (err2) console.error("Error registrando log:", err2.message);

          if (success) {
            res.json({
              success: true,
              person: bestMatch.name,
              dni: bestMatch.dni,
              distance: bestDistance.toFixed(3),
            });
          } else {
            res.json({
              success: false,
              message: "No coincide con ningún rostro registrado",
              distance: bestDistance.toFixed(3),
            });
          }
        }
      );
    });
  } catch (err) {
    console.error("Error al validar:", err);
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// =====================================================
// ✅ LOGS DE ACCESOS (con auth)
// =====================================================

app.get("/access-log/:limit", requireAuth, requirePermission('reports'), (req, res) => {
  const limit = parseInt(req.params.limit);
  const query =
    limit > 0
      ? "SELECT * FROM access_log ORDER BY id DESC LIMIT ?"
      : "SELECT * FROM access_log ORDER BY id DESC";
  const params = limit > 0 ? [limit] : [];
  db.all(query, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.get("/access-log/export/csv", requireAuth, requirePermission('reports'), (req, res) => {
  db.all("SELECT * FROM access_log ORDER BY id DESC", (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });

    const header = "ID,Nombre,Éxito,Distancia,FechaHora\n";
    const csv =
      header +
      rows
        .map(
          (r) =>
            `${r.id},"${r.name}",${r.success},${r.distance},${r.timestamp}`
        )
        .join("\n");

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=access_log.csv"
    );
    res.send(csv);
  });
});

// =====================================================
// ✅ SERVIR ARCHIVOS ESTÁTICOS
// =====================================================
app.use(express.static(path.join(__dirname, "frontend")));

// Redirigir raíz al login
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "frontend", "login.html"));
});

// Servir archivos estáticos

app.use('/static', express.static(path.join(__dirname, "static"))); // AGREGAR ESTA LÍNEA

// =====================================================
const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Servidor corriendo en puerto ${PORT}`);
});