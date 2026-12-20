(() => {
  const formatter = new Intl.NumberFormat('en');
  const sites = [{ id: 'intercape', name: 'INTERCAPE' }];
  const $ = (id) => document.getElementById(id);

  function setStatus(message, state = '') {
    const status = $('statusMessage');
    status.querySelector('.status-copy').textContent = message;
    status.className = `status ${state}`.trim();
  }

  function render(summary) {
    const bySite = new Map((summary || []).map((row) => [String(row.site), row]));
    let pageViews = 0;
    let visitors = 0;
    const body = $('siteRows');
    body.replaceChildren();

    for (const site of sites) {
      const values = bySite.get(site.id) || {};
      const views = Number(values.page_views) || 0;
      const unique = Number(values.unique_visitors) || 0;
      pageViews += views;
      visitors += unique;
      const row = document.createElement('tr');
      for (const [label, value] of [['Website', site.name], ['Page visits', views], ['Unique visitors', unique]]) {
        const cell = document.createElement('td');
        cell.dataset.label = label;
        cell.textContent = label === 'Website' ? value : formatter.format(value);
        row.append(cell);
      }
      body.append(row);
    }
    $('totalPageViews').textContent = formatter.format(pageViews);
    $('totalVisitors').textContent = formatter.format(visitors);
  }

  async function load() {
    $('refreshButton').disabled = true;
    $('setupPanel').hidden = true;
    setStatus('Loading website visits…');
    try {
      const statusResponse = await fetch('/api/status', { headers: { Accept: 'application/json' } });
      const status = await statusResponse.json();
      if (!statusResponse.ok) throw new Error(status.error || 'Could not check analytics setup.');
      if (!status.connected) {
        $('totalPageViews').textContent = '—';
        $('totalVisitors').textContent = '—';
        $('siteRows').innerHTML = '<tr><td colspan="3" class="empty">Connect PostHog to load visit counts.</td></tr>';
        $('setupPanel').hidden = false;
        setStatus('Analytics connection is not configured.', 'error');
        return;
      }
      const days = Number($('dateRange').value);
      const response = await fetch(`/api/analytics?days=${days}`, { headers: { Accept: 'application/json' } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load website visits.');
      render(data.summary);
      setStatus(`Updated ${new Date().toLocaleTimeString()}.`, 'success');
    } catch (error) {
      setStatus(error.message || 'Could not load website visits.', 'error');
    } finally {
      $('refreshButton').disabled = false;
    }
  }

  $('refreshButton').addEventListener('click', load);
  $('dateRange').addEventListener('change', load);
  load();
})();
