// Verificar autenticación y permisos de admin
const sessionId = localStorage.getItem('sessionId');
const role = localStorage.getItem('role');

if (!sessionId || role !== 'admin') {
  alert('No tenés permisos para acceder a esta página');
  window.location.href = '/index.html';
}

// Cargar usuarios al inicio
loadUsers();

// Crear usuario
document.getElementById('formCreateUser').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const username = document.getElementById('newUsername').value;
  const password = document.getElementById('newPassword').value;
  const role = document.getElementById('newRole').value;
  
  // Obtener permisos seleccionados
  const permissions = [];
  if (document.getElementById('permPersons').checked) permissions.push('persons');
  if (document.getElementById('permValidate').checked) permissions.push('validate');
  if (document.getElementById('permReports').checked) permissions.push('reports');
  
  const permissionsStr = permissions.join(',');
  
  try {
    const response = await fetch('/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Id': sessionId
      },
      body: JSON.stringify({ username, password, role, permissions: permissionsStr })
    });
    
    const data = await response.json();
    const messageDiv = document.getElementById('createMessage');
    
    if (data.success) {
      messageDiv.innerHTML = '<div class="alert alert-success">✅ Usuario creado correctamente</div>';
      document.getElementById('formCreateUser').reset();
      loadUsers();
      
      setTimeout(() => messageDiv.innerHTML = '', 3000);
    } else {
      messageDiv.innerHTML = `<div class="alert alert-danger">❌ ${data.error}</div>`;
    }
  } catch (error) {
    console.error('Error:', error);
    document.getElementById('createMessage').innerHTML = '<div class="alert alert-danger">Error de conexión</div>';
  }
});

// Cargar lista de usuarios
async function loadUsers() {
  try {
    const response = await fetch('/api/users', {
      headers: { 'X-Session-Id': sessionId }
    });
    
    const users = await response.json();
    const tbody = document.querySelector('#tableUsers tbody');
    tbody.innerHTML = '';
    
    users.forEach(user => {
      const tr = document.createElement('tr');
      const permissionsBadges = user.permissions 
        ? user.permissions.split(',').map(p => `<span class="badge bg-info me-1">${p}</span>`).join('')
        : '<span class="badge bg-secondary">Sin permisos</span>';
      
      tr.innerHTML = `
        <td>${user.id}</td>
        <td>${user.username}</td>
        <td><span class="badge ${user.role === 'admin' ? 'bg-danger' : 'bg-primary'}">${user.role}</span></td>
        <td>${permissionsBadges}</td>
        <td>
          <button class="btn btn-sm btn-warning" onclick="openChangePasswordModal(${user.id}, '${user.username}')">
            🔑 Cambiar Contraseña
          </button>
          ${user.id !== 1 ? `
            <button class="btn btn-sm btn-danger" onclick="deleteUser(${user.id}, '${user.username}')">
              🗑️ Eliminar
            </button>
          ` : ''}
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (error) {
    console.error('Error cargando usuarios:', error);
  }
}

// Abrir modal para cambiar contraseña
function openChangePasswordModal(userId, username) {
  document.getElementById('changePasswordUserId').value = userId;
  document.getElementById('changePasswordUsername').value = username;
  document.getElementById('newPasswordChange').value = '';
  document.getElementById('confirmPassword').value = '';
  document.getElementById('passwordMessage').innerHTML = '';
  
  const modal = new bootstrap.Modal(document.getElementById('modalChangePassword'));
  modal.show();
}

// Guardar nueva contraseña
async function saveNewPassword() {
  const userId = document.getElementById('changePasswordUserId').value;
  const newPassword = document.getElementById('newPasswordChange').value;
  const confirmPassword = document.getElementById('confirmPassword').value;
  const messageDiv = document.getElementById('passwordMessage');
  
  // Validaciones
  if (newPassword.length < 4) {
    messageDiv.innerHTML = '<div class="alert alert-warning">La contraseña debe tener al menos 4 caracteres</div>';
    return;
  }
  
  if (newPassword !== confirmPassword) {
    messageDiv.innerHTML = '<div class="alert alert-danger">Las contraseñas no coinciden</div>';
    return;
  }
  
  try {
    const response = await fetch(`/api/users/${userId}/password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Id': sessionId
      },
      body: JSON.stringify({ password: newPassword })
    });
    
    const data = await response.json();
    
    if (data.success) {
      messageDiv.innerHTML = '<div class="alert alert-success">✅ Contraseña actualizada correctamente</div>';
      setTimeout(() => {
        bootstrap.Modal.getInstance(document.getElementById('modalChangePassword')).hide();
      }, 1500);
    } else {
      messageDiv.innerHTML = `<div class="alert alert-danger">❌ ${data.error}</div>`;
    }
  } catch (error) {
    console.error('Error:', error);
    messageDiv.innerHTML = '<div class="alert alert-danger">Error de conexión</div>';
  }
}

// Eliminar usuario
async function deleteUser(id, username) {
  if (!confirm(`¿Eliminar el usuario "${username}"?`)) return;
  
  try {
    const response = await fetch(`/api/users/${id}`, {
      method: 'DELETE',
      headers: { 'X-Session-Id': sessionId }
    });
    
    const data = await response.json();
    if (data.success) {
      alert('✅ Usuario eliminado');
      loadUsers();
    } else {
      alert('❌ Error: ' + data.error);
    }
  } catch (error) {
    console.error('Error:', error);
    alert('Error de conexión');
  }
}