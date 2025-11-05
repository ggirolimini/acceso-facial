// Verificar autenticación
const sessionId = localStorage.getItem('sessionId');
if (!sessionId) {
  window.location.href = '/login.html';
}

const video = document.getElementById("video");
const canvas = document.getElementById("canvas");
const context = canvas.getContext("2d");
const statusText = document.getElementById("status");
const btnValidate = document.getElementById("btnValidate");

async function init() {
  await faceapi.nets.tinyFaceDetector.loadFromUri("/models");
  await faceapi.nets.faceLandmark68Net.loadFromUri("/models");
  await faceapi.nets.faceRecognitionNet.loadFromUri("/models");

  statusText.textContent = "Modelos cargados ✅";
  startCamera();
}

function startCamera() {
  navigator.mediaDevices
    .getUserMedia({ video: true })
    .then((stream) => {
      video.srcObject = stream;
    })
    .catch((err) => {
      alert("No se pudo acceder a la cámara: " + err);
    });
}

btnValidate.onclick = async () => {
  statusText.textContent = "Validando rostro...";
  context.drawImage(video, 0, 0, canvas.width, canvas.height);

  const detections = await faceapi
    .detectSingleFace(canvas, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detections) {
    statusText.textContent = "No se detectó rostro 😕";
    return;
  }

  // Dibujar cuadrado rojo
  const box = detections.detection.box;
  context.beginPath();
  context.rect(box.x, box.y, box.width, box.height);
  context.lineWidth = 2;
  context.strokeStyle = "red";
  context.stroke();

  const dataUrl = canvas.toDataURL("image/jpeg");
  const res = await fetch("/validate", {
    method: "POST",
    headers: { 
      "Content-Type": "application/json",
      "X-Session-Id": sessionId
    },
    body: JSON.stringify({ image: dataUrl }),
  });

  if (res.status === 401) {
    localStorage.clear();
    window.location.href = '/login.html';
    return;
  }

  const json = await res.json();
  if (json.success) {
    statusText.textContent = `✅ Rostro validado: ${json.person}`;
  } else {
    statusText.textContent = "❌ No se reconoció el rostro";
  }
  loadLastLogs();
};

init();

async function loadLastLogs() {
  const res = await fetch('/access-log/10', {
    headers: { 'X-Session-Id': sessionId }
  });
  
  if (res.status === 401) {
    localStorage.clear();
    window.location.href = '/login.html';
    return;
  }
  
  const data = await res.json();
  const tbody = document.querySelector('#log-table tbody');
  tbody.innerHTML = '';
  data.forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${r.id}</td>
      <td>${r.name}</td>
      <td>${r.success ? '✅ Válido' : '❌ Inválido'}</td>
      <td>${r.distance ? r.distance.toFixed(3) : '-'}</td>
      <td>${r.timestamp}</td>`;
    tbody.appendChild(tr);
  });
}
setInterval(loadLastLogs, 5000);
loadLastLogs();