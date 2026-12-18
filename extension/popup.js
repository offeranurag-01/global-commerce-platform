const on = document.getElementById('on');
chrome.storage.local.get({ enabled: true }, (s) => { on.checked = s.enabled; });
on.addEventListener('change', () => chrome.storage.local.set({ enabled: on.checked }));
document.getElementById('f').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = document.getElementById('q').value.trim().slice(0, 120);
  if (q) chrome.tabs.create({ url: 'https://buysense.online/search?q=' + encodeURIComponent(q) + '&utm_source=extension' });
});
