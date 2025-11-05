// Verificar autenticación
const sessionId = localStorage.getItem('sessionId');
if (!sessionId) {
  window.location.href = '/login.html';
}

async function loadReport() {
  const limit = document.getElementById('limit').value;
  const res = await fetch(`/access-log/${limit}`, {
    headers: { 'X-Session-Id': sessionId }
  });

  if (res.status === 401) {
    localStorage.clear();
    window.location.href = '/login.html';
    return;
  }

  const data = await res.json();

  const tbody = document.querySelector('#table-report tbody');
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

document.getElementById('limit').onchange = loadReport;
document.getElementById('btnExport').onclick = () => {
  window.location.href = '/access-log/export/csv';
};

loadReport();