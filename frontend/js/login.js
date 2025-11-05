// Verificar si ya hay sesión activa
window.addEventListener('DOMContentLoaded', async () => {
  const sessionId = localStorage.getItem('sessionId');
  if (sessionId) {
    const response = await fetch('/api/check-session', {
      headers: { 'X-Session-Id': sessionId }
    });
    const data = await response.json();
    if (data.authenticated) {
      window.location.href = '/index.html';
    }
  }
});

// Manejar el formulario de login
document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const username = document.getElementById('username').value;
  const password = document.getElementById('password').value;
  const errorDiv = document.getElementById('errorMessage');
  
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    
    const data = await response.json();
    
    if (data.success) {
      // Guardar el sessionId en localStorage
      localStorage.setItem('sessionId', data.sessionId);
      localStorage.setItem('username', data.user.username);
      localStorage.setItem('role', data.user.role);
      localStorage.setItem('permissions', data.user.permissions);
      
      // Redirigir al dashboard
      window.location.href = '/index.html';
    } else {
      errorDiv.textContent = data.error || 'Error al iniciar sesión';
      errorDiv.classList.remove('d-none');
    }
  } catch (error) {
    errorDiv.textContent = 'Error de conexión';
    errorDiv.classList.remove('d-none');
  }
});