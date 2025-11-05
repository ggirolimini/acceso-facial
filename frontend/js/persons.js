// Verificar autenticación
const sessionId = localStorage.getItem('sessionId');
if (!sessionId) {
  window.location.href = '/login.html';
}

const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const context = canvas.getContext('2d');
let currentPhoto = null;
let currentEmbedding = null;

async function init() {
  // Cargar modelos de face-api
  await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
  await faceapi.nets.faceLandmark68Net.loadFromUri('/models');
  await faceapi.nets.faceRecognitionNet.loadFromUri('/models');

  // Iniciar cámara
  const stream = await navigator.mediaDevices.getUserMedia({ video: true });
  video.srcObject = stream;

  document.getElementById('btnCapture').onclick = captureFace;
  document.getElementById('btnSave').onclick = savePerson;

  loadPersons();
}

async function captureFace() {
  // Dibujar frame actual
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  currentPhoto = canvas.toDataURL('image/jpeg');

  // Detectar rostro y obtener embedding
  const detection = await faceapi
    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) {
    alert('No se detectó ningún rostro 😕');
    currentEmbedding = null;
    return;
  }

  currentEmbedding = Array.from(detection.descriptor);
  alert('Rostro capturado correctamente ✅');
}

async function savePerson() {
  const name = document.getElementById('name').value.trim();
  const dni = document.getElementById('dni').value.trim();
  const manzana = document.getElementById('manzana').value.trim();
  const lote = document.getElementById('lote').value.trim();
  const duplex = document.getElementById('duplex').value.trim();
  
  if (!name) return alert('Debe ingresar un nombre');
  if (!dni) return alert('Debe ingresar un DNI');
  if (!currentPhoto) return alert('Debe capturar una foto');
  if (!currentEmbedding) return alert('Debe capturar el rostro antes de guardar');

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
    alert('✅ Persona guardada correctamente\n📁 Foto guardada en: ' + json.photoPath);
    
    // Limpiar formulario
    document.getElementById('name').value = '';
    document.getElementById('dni').value = '';
    document.getElementById('manzana').value = '';
    document.getElementById('lote').value = '';
    document.getElementById('duplex').value = '';
    currentPhoto = null;
    currentEmbedding = null;
    
    // Limpiar canvas
    context.clearRect(0, 0, canvas.width, canvas.height);
    
    loadPersons();
  } else {
    alert('Error al guardar: ' + (json.error || 'desconocido'));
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