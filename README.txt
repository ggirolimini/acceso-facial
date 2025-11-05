# Proyecto Reconocimiento Facial con Node.js + face-api.js + SQLite

## Instalación
1. Instalar dependencias:
   ```bash
   npm install
   ```

2. Descargar modelos de face-api.js y colocarlos en la carpeta `models`:
   - ssd_mobilenetv1_model-weights_manifest.json + bin
   - face_landmark_68_model-weights_manifest.json + bin
   - face_recognition_model-weights_manifest.json + bin

   Los modelos están aquí:
   https://github.com/justadudewhohacks/face-api.js-models

3. Ejecutar servidor:
   ```bash
   npm start
   ```

4. Abrir en navegador:
   ```
   http://localhost:3000
   ```

## Uso
- Registrar persona: ingresar nombre, tomar foto, clic en **Registrar**.
- Validar: tomar otra foto y clic en **Validar**.
