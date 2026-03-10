const uploadZone = document.getElementById('uploadZone');
const fileInput = document.getElementById('fileInput');
const compressBtn = document.getElementById('compressBtn');
const resultsSection = document.getElementById('resultsSection');
const resultsGrid = document.getElementById('resultsGrid');
const qualityInput = document.getElementById('quality');
const formatSelect = document.getElementById('format');
let selectedFiles = [];
uploadZone.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => {
  selectedFiles = Array.from(e.target.files || []);
  compressBtn.disabled = !selectedFiles.length;
  e.target.value = '';
});
compressBtn.addEventListener('click', async () => {
  if (!selectedFiles.length) return;
  resultsSection.hidden = false;
  resultsGrid.innerHTML = '<div class="loading">正在压缩...</div>';
  const formData = new FormData();
  selectedFiles.forEach(f => formData.append('images', f));
  formData.append('quality', qualityInput.value);
  formData.append('format', formatSelect.value);
  try {
    const res = await fetch('/api/compress-batch', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '压缩失败');
    resultsGrid.innerHTML = data.map(r => r.error ? '<p class="error-text">' + r.originalName + ': ' + r.error + '</p>' : '<div class="result-card"><a href="' + r.downloadPath + '" download class="btn">下载 ' + r.originalName + '</a></div>').join('');
  } catch (err) { resultsGrid.innerHTML = '<p class="error-text">' + err.message + '</p>'; }
});
