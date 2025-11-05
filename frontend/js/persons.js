// Verificar autenticación
const sessionId = localStorage.getItem('sessionId');
if (!sessionId) {
  window.location.href = '/login.html';
}

const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const context = canvas.getContext('2d');
const statusIndicator = document.getElementById('statusIndicator');
const btnSave = document.getElementById('btnSave');
const capturedPreview = document.getElementById('capturedPreview');
const previewContainer = document.getElementById('previewContainer');

let currentPhoto = null;
let currentEmbedding = null;
let isDetecting = false;
let isCaptured = false;

async function init() {
  statusIndicator.textContent = '🔄 Cargando modelos...';
  
  // Cargar modelos de face-api
  await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
  await faceapi.nets.faceLandmark68Net.loadFromUri('/models');
  await faceapi.nets.faceRecognitionNet.loadFromUri('/models');

  statusIndicator.textContent = '📷 Iniciando cámara...';

  // Iniciar cámara
  const stream = await navigator.mediaDevices.getUserMedia({ 
    video: { width: 640, height: 480 } 
  });
  video.srcObject = stream;

  // Esperar a que el video esté listo
  video.addEventListener('loadedmetadata', () => {
    statusIndicator.textContent = '✅ Cámara lista';
    startFaceDetection();
  });

  document.getElementById('btnCapture').onclick = captureFace;
  document.getElementById('btnSave').onclick = savePerson;

  loadPersons();
}

// Detección de rostro en tiempo real
// Detección de rostro en tiempo real
async function startFaceDetection() {
  if (isDetecting) return;
  isDetecting = true;

  const cameraContainer = document.getElementById('cameraContainer');

  const detectFrame = async () => {
    if (video.readyState === video.HAVE_ENOUGH_DATA && !isCaptured) {
      // Limpiar canvas
      context.clearRect(0, 0, canvas.width, canvas.height);

      // Detectar rostro directamente del video
      const detection = await faceapi
        .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks();

      if (detection) {
        // ROSTRO DETECTADO - Borde VERDE
        cameraContainer.className = 'camera-container border-green';
        statusIndicator.textContent = '🟢 Rostro detectado';
        statusIndicator.style.background = 'rgba(40, 167, 69, 0.9)';

        // Calcular la escala entre video real y canvas
        const scaleX = canvas.width / video.videoWidth;
        const scaleY = canvas.height / video.videoHeight;

        // Dibujar cuadrado ROJO alrededor del rostro
        const box = detection.detection.box;
        const scaledBox = {
          x: box.x * scaleX,
          y: box.y * scaleY,
          width: box.width * scaleX,
          height: box.height * scaleY
        };

        context.strokeStyle = '#ff0000';
        context.lineWidth = 4;
        context.strokeRect(scaledBox.x, scaledBox.y, scaledBox.width, scaledBox.height);

        // Dibujar esquinas para efecto moderno
        const cornerSize = 20;
        context.strokeStyle = '#ff0000';
        context.lineWidth = 5;
        
        // Esquina superior izquierda
        context.beginPath();
        context.moveTo(scaledBox.x, scaledBox.y + cornerSize);
        context.lineTo(scaledBox.x, scaledBox.y);
        context.lineTo(scaledBox.x + cornerSize, scaledBox.y);
        context.stroke();
        
        // Esquina superior derecha
        context.beginPath();
        context.moveTo(scaledBox.x + scaledBox.width - cornerSize, scaledBox.y);
        context.lineTo(scaledBox.x + scaledBox.width, scaledBox.y);
        context.lineTo(scaledBox.x + scaledBox.width, scaledBox.y + cornerSize);
        context.stroke();
        
        // Esquina inferior izquierda
        context.beginPath();
        context.moveTo(scaledBox.x, scaledBox.y + scaledBox.height - cornerSize);
        context.lineTo(scaledBox.x, scaledBox.y + scaledBox.height);
        context.lineTo(scaledBox.x + cornerSize, scaledBox.y + scaledBox.height);
        context.stroke();
        
        // Esquina inferior derecha
        context.beginPath();
        context.moveTo(scaledBox.x + scaledBox.width - cornerSize, scaledBox.y + scaledBox.height);
        context.lineTo(scaledBox.x + scaledBox.width, scaledBox.y + scaledBox.height);
        context.lineTo(scaledBox.x + scaledBox.width, scaledBox.y + scaledBox.height - cornerSize);
        context.stroke();

      } else {
        // NO HAY ROSTRO - Borde ROJO
        cameraContainer.className = 'camera-container border-red';
        statusIndicator.textContent = '🔴 No se detecta rostro';
        statusIndicator.style.background = 'rgba(220, 53, 69, 0.9)';
      }
    }

    requestAnimationFrame(detectFrame);
  };

  detectFrame();
}

async function captureFace() {
  const cameraContainer = document.getElementById('cameraContainer');
  
  // Detectar rostro en el video actual
  const detection = await faceapi
    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) {
    alert('❌ No se detectó ningún rostro\n\nAsegurate de que tu cara esté visible y centrada en la cámara.');
    return;
  }

  // Capturar foto del video
  isCaptured = true;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  currentPhoto = canvas.toDataURL('image/jpeg', 0.9);
  currentEmbedding = Array.from(detection.descriptor);

  // Cambiar borde a AZUL
  cameraContainer.className = 'camera-container border-blue';
  statusIndicator.textContent = '🔵 Foto capturada';
  statusIndicator.style.background = 'rgba(0, 123, 255, 0.9)';

  // Mostrar preview
  capturedPreview.src = currentPhoto;
  previewContainer.style.display = 'block';

  // Habilitar botón guardar
  btnSave.disabled = false;

  // Dibujar el cuadrado final en AZUL sobre el canvas capturado
  const scaleX = canvas.width / video.videoWidth;
  const scaleY = canvas.height / video.videoHeight;
  const box = detection.detection.box;
  const scaledBox = {
    x: box.x * scaleX,
    y: box.y * scaleY,
    width: box.width * scaleX,
    height: box.height * scaleY
  };

  context.strokeStyle = '#007bff';
  context.lineWidth = 6;
  context.strokeRect(scaledBox.x, scaledBox.y, scaledBox.width, scaledBox.height);
  
  // Texto "CAPTURADO"
  context.fillStyle = '#007bff';
  context.font = 'bold 30px Arial';
  context.fillText('✓ CAPTURADO', scaledBox.x + 10, scaledBox.y - 10);

  alert('✅ Rostro capturado correctamente\n\nAhora podés completar los datos y guardar.');
}

async function savePerson() {
  const name = document.getElementById('name').value.trim();
  const dni = document.getElementById('dni').value.trim();
  const manzana = document.getElementById('manzana').value.trim();
  const lote = document.getElementById('lote').value.trim();
  const duplex = document.getElementById('duplex').value.trim();
  
  if (!name) return alert('❌ Debe ingresar un nombre');
  if (!dni) return alert('❌ Debe ingresar un DNI');
  if (!currentPhoto) return alert('❌ Debe capturar una foto primero');
  if (!currentEmbedding) return alert('❌ Debe capturar el rostro antes de guardar');

  btnSave.disabled = true;
  btnSave.textContent = '⏳ Guardando...';

  const res = await fetch('/persons', {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'X-Session-Id': sessionId
    },
    body: JSON.stringify({
      name,
      dni,
      manzana,
      lote,
      duplex,
      photo: currentPhoto,
      embedding: currentEmbedding
    })
  });

  const json = await res.json();
  
  if (json.success) {
    alert('✅ Persona guardada correctamente\n📁 Foto: ' + json.photoPath);
    
    // Limpiar todo
    document.getElementById('name').value = '';
    document.getElementById('dni').value = '';
    document.getElementById('manzana').value = '';
    document.getElementById('lote').value = '';
    document.getElementById('duplex').value = '';
    currentPhoto = null;
    currentEmbedding = null;
    isCaptured = false;
    
    // Ocultar preview
    previewContainer.style.display = 'none';
    
    // Reiniciar detección
// Reiniciar detección
document.getElementById('cameraContainer').className = 'camera-container';
context.clearRect(0, 0, canvas.width, canvas.height);
btnSave.disabled = true;
btnSave.textContent = '💾 Guardar Persona';
    
    loadPersons();
  } else {
    alert('❌ Error al guardar: ' + (json.error || 'desconocido'));
    btnSave.disabled = false;
    btnSave.textContent = '💾 Guardar Persona';
    
    if (res.status === 401) {
      localStorage.clear();
      window.location.href = '/login.html';
    }
  }
}

async function loadPersons() {
  const res = await fetch('/persons', {
    headers: { 'X-Session-Id': sessionId }
  });
  
  if (res.status === 401) {
    localStorage.clear();
    window.location.href = '/login.html';
    return;
  }
  
  const persons = await res.json();
  const tbody = document.querySelector('#table-persons tbody');
  tbody.innerHTML = '';

  persons.forEach(p => {
    const tr = document.createElement('tr');
    
    const ubicacion = [p.manzana, p.lote, p.duplex]
      .filter(v => v && v.trim())
      .map((v, i) => ['Mz:', 'Lt:', 'Dx:'][i] + v)
      .join(' ') || '-';
    
    tr.innerHTML = `
      <td>${p.id}</td>
      <td>${p.name}</td>
      <td>${p.dni || '-'}</td>
      <td><small>${ubicacion}</small></td>
      <td>
        ${p.photo_path ? 
          `<a href="${p.photo_path}" target="_blank" class="btn btn-sm btn-info">👁️ Ver</a>` : 
          '-'}
      </td>
      <td>
        <button class="btn btn-sm btn-danger" onclick="deletePerson(${p.id})">🗑️</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function deletePerson(id) {
  if (!confirm('¿Eliminar esta persona?')) return;
  await fetch(`/persons/${id}`, { 
    method: 'DELETE',
    headers: { 'X-Session-Id': sessionId }
  });
  loadPersons();
}

init();