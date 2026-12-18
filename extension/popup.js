const on = document.getElementById('on');
chrome.storage.local.get({ enabled: true }, (s) => { on.checked = s.enabled; });
on.addEventListener('change', () => chrome.storage.local.set({ enabled: on.checked }));
document.getElementById('f').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = document.getElementById('q').value.trim().slice(0, 120);
  if (q) chrome.tabs.create({ url: 'https://buysense.online/search?q=' + encodeURIComponent(q) + '&utm_source=extension' });
});
document.getElementById('cmp').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  // Ask the page to show the BuySense panel; if the page can't run it (browser pages), search BuySense for the tab title instead.
  chrome.tabs.sendMessage(tab.id, { type: 'buysense:compare-page' }, () => {
    if (chrome.runtime.lastError && tab.title) chrome.tabs.create({ url: 'https://buysense.online/search?q=' + encodeURIComponent(tab.title.slice(0, 120)) + '&utm_source=extension' });
    window.close();
  });
});
