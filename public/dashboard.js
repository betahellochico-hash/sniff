(() => {
  const formatter = new Intl.NumberFormat('en-KE');
  const currency = new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 });
  const sites = ['buscar', 'tahmeed'];
  const $ = (id) => document.getElementById(id);
  const statusMessage = $('statusMessage');
  const setupPanel = $('setupPanel');
  const countAnimations = new WeakMap();
  const eventNames = {
    page_view: 'Page view',
    site_click: 'Site click',
    whatsapp_redirect: 'WhatsApp redirect'
  };

  function setStatus(message, state = '') {
    statusMessage.querySelector('.status-copy').textContent = message;
    statusMessage.className = `status ${state}`.trim();
  }

  function animateMetric(element, value, format) {
    const previous = Number(element.dataset.value);
    const startValue = Number.isFinite(previous) ? previous : 0;
    const endValue = Number(value) || 0;
    const formatterForValue = format === 'currency' ? currency : formatter;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const previousFrame = countAnimations.get(element);
    if (previousFrame) cancelAnimationFrame(previousFrame);

    const display = (number) => {
      element.textContent = format === 'currency'
        ? currency.format(Math.round(number))
        : formatterForValue.format(Math.round(number));
    };
    if (reduceMotion || startValue === endValue) {
      display(endValue);
      element.dataset.value = String(endValue);
      return;
    }

    const startTime = performance.now();
    const duration = 650;
    const update = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - (1 - progress) ** 3;
      display(startValue + (endValue - startValue) * eased);
      if (progress < 1) {
        countAnimations.set(element, requestAnimationFrame(update));
      } else {
        countAnimations.delete(element);
        element.dataset.value = String(endValue);
      }
    };
    countAnimations.set(element, requestAnimationFrame(update));
  }

  function renderSummary(rows) {
    const summary = Object.fromEntries(rows.map((row) => [String(row.site), row]));
    let pageViews = 0;
    let clicks = 0;
    let whatsappClicks = 0;
    let bookingValue = 0;
    let uniqueVisitors = 0;

    $('siteRows').replaceChildren();
    $('browserRows').replaceChildren();
    $('clickRows').replaceChildren();
    for (const site of sites) {
      const values = summary[site] || {};
      const row = document.createElement('tr');
      const label = site === 'buscar' ? 'BUSCAR' : 'TAHMEED';
      const cells = [
        ['Website', label, 'site-name'],
        ['Visitors', formatter.format(Number(values.unique_visitors) || 0)],
        ['Views', formatter.format(Number(values.page_views) || 0)],
        ['Clicks', formatter.format(Number(values.clicks) || 0)],
        ['WhatsApp', formatter.format(Number(values.whatsapp_clicks) || 0)],
        ['Booking value', currency.format(Number(values.booking_value_kes) || 0)]
      ];
      cells.forEach(([labelText, text, className]) => {
        const cell = document.createElement('td');
        cell.textContent = text;
        cell.dataset.label = labelText;
        if (className) cell.className = className;
        row.append(cell);
      });
      $('siteRows').append(row);
      pageViews += Number(values.page_views) || 0;
      clicks += Number(values.clicks) || 0;
      whatsappClicks += Number(values.whatsapp_clicks) || 0;
      bookingValue += Number(values.booking_value_kes) || 0;
      // These are site-level distinct browsers; the same browser on both sites is counted twice.
      uniqueVisitors += Number(values.unique_visitors) || 0;
    }

    animateMetric($('totalPageViews'), pageViews, 'number');
    animateMetric($('totalClicks'), clicks, 'number');
    animateMetric($('totalWhatsApp'), whatsappClicks, 'number');
    animateMetric($('totalBookingValue'), bookingValue, 'currency');
    animateMetric($('totalVisitors'), uniqueVisitors, 'number');
  }

  function renderBreakdowns(browsers, clicks) {
    const browserBody = $('browserRows');
    browserBody.replaceChildren();
    for (const item of browsers || []) {
      const row = document.createElement('tr');
      const values = [
        ['Website', String(item.site || '').toUpperCase()],
        ['Browser', item.browser || 'Unknown browser'],
        ['Visitors', formatter.format(Number(item.visitors) || 0)],
        ['Views', formatter.format(Number(item.page_views) || 0)]
      ];
      values.forEach(([label, value]) => {
        const cell = document.createElement('td'); cell.textContent = value; cell.dataset.label = label; row.append(cell);
      });
      browserBody.append(row);
    }
    if (!browserBody.children.length) browserBody.innerHTML = '<tr><td colspan="4" class="empty">No browser data in this period.</td></tr>';

    const clickBody = $('clickRows');
    clickBody.replaceChildren();
    for (const item of clicks || []) {
      const row = document.createElement('tr');
      const values = [
        ['Website', String(item.site || '').toUpperCase()],
        ['Link or button', item.click_label || 'Unlabeled click'],
        ['Page', item.page_path || '—'],
        ['Clicks', formatter.format(Number(item.clicks) || 0)]
      ];
      values.forEach(([label, value]) => {
        const cell = document.createElement('td'); cell.textContent = value; cell.dataset.label = label; row.append(cell);
      });
      clickBody.append(row);
    }
    if (!clickBody.children.length) clickBody.innerHTML = '<tr><td colspan="4" class="empty">No labeled clicks in this period.</td></tr>';
  }

  function renderChart(rows, days) {
    const values = new Map();
    for (const row of rows) {
      if (row.event !== 'whatsapp_redirect') continue;
      const day = String(row.day).slice(0, 10);
      const daily = values.get(day) || { buscar: 0, tahmeed: 0 };
      if (sites.includes(String(row.site))) daily[row.site] = Number(row.booking_value_kes) || 0;
      values.set(day, daily);
    }

    const end = new Date();
    end.setUTCHours(0, 0, 0, 0);
    const chartDays = Array.from({ length: days }, (_, index) => {
      const date = new Date(end);
      date.setUTCDate(end.getUTCDate() - days + index + 1);
      return date.toISOString().slice(0, 10);
    });
    const maximum = Math.max(1, ...chartDays.flatMap((day) => {
      const daily = values.get(day) || { buscar: 0, tahmeed: 0 };
      return [daily.buscar, daily.tahmeed];
    }));
    const chart = $('dailyChart');
    chart.style.setProperty('--chart-days', String(days));
    chart.replaceChildren();
    chartDays.forEach((day) => {
      const daily = values.get(day) || { buscar: 0, tahmeed: 0 };
      const group = document.createElement('div');
      group.className = 'chart-day';
      group.title = `${day}: BUSCAR ${currency.format(daily.buscar)}, TAHMEED ${currency.format(daily.tahmeed)}`;
      group.setAttribute('aria-label', group.title);
      for (const site of sites) {
        const bar = document.createElement('span');
        bar.className = `chart-bar ${site}`;
        bar.style.height = `${daily[site] ? Math.max(3, daily[site] / maximum * 100) : 0}%`;
        group.append(bar);
      }
      chart.append(group);
    });

    const axis = document.querySelector('.chart-axis');
    axis.style.setProperty('--chart-days', String(days));
    axis.replaceChildren();
    const tickCount = Math.min(5, days);
    for (let index = 0; index < tickCount; index += 1) {
      const dayIndex = Math.round(index * (days - 1) / Math.max(1, tickCount - 1));
      const tickDate = new Date(`${chartDays[dayIndex]}T00:00:00Z`);
      const tick = document.createElement('span');
      tick.textContent = new Intl.DateTimeFormat('en-KE', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(tickDate);
      axis.append(tick);
    }
  }

  function renderEvents(rows) {
    const body = $('eventRows');
    body.replaceChildren();
    $('eventCount').textContent = `${rows.length} events`;
    if (!rows.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 5;
      cell.className = 'empty';
      cell.textContent = 'No events in this period yet.';
      row.append(cell);
      body.append(row);
      return;
    }

    rows.forEach((event) => {
      const row = document.createElement('tr');
      const timestamp = new Date(event.timestamp);
      const routeOrPage = event.route || event.page_path || '—';
      const fare = event.event === 'whatsapp_redirect' && event.route
        && event.fare_kes !== null && event.fare_kes !== undefined
        ? currency.format(Number(event.fare_kes) || 0)
        : event.click_label || event.source || '—';
      const cells = [
        ['Time', Number.isNaN(timestamp.getTime()) ? '—' : timestamp.toLocaleString()],
        ['Website', String(event.site || '').toUpperCase()],
        ['Event', eventNames[event.event] || event.event],
        ['Page / route', routeOrPage],
        ['Fare (KES)', fare]
      ];
      cells.forEach(([label, text]) => {
        const cell = document.createElement('td');
        cell.textContent = String(text);
        cell.dataset.label = label;
        row.append(cell);
      });
      body.append(row);
    });
  }

  function clearData() {
    for (const id of ['totalPageViews', 'totalClicks', 'totalWhatsApp', 'totalBookingValue', 'totalVisitors']) {
      $(id).textContent = '—';
      delete $(id).dataset.value;
    }
    $('siteRows').replaceChildren();
    $('dailyChart').replaceChildren();
    $('eventRows').replaceChildren();
    $('eventCount').textContent = '';
  }

  async function loadData() {
    const days = Number($('dateRange').value);
    $('refreshButton').disabled = true;
    setStatus('Loading analytics from PostHog…');
    setupPanel.hidden = true;

    try {
      const statusResponse = await fetch('/api/status', { headers: { Accept: 'application/json' } });
      const configuration = await statusResponse.json();
      if (!statusResponse.ok) throw new Error(configuration.error || 'Could not check PostHog setup.');
      if (!configuration.connected) {
        clearData();
        setupPanel.hidden = false;
        setStatus('Finish the one-time PostHog connection to load analytics.', 'error');
        return;
      }

      const response = await fetch(`/api/analytics?days=${days}`, { headers: { Accept: 'application/json' } });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Analytics request failed (${response.status}).`);
      }
      renderSummary(data.summary);
      renderBreakdowns(data.browsers, data.popular_clicks);
      renderChart(data.daily, days);
      renderEvents(data.recent);
      setStatus('Connected to PostHog. Booking value is summed from fares sent in WhatsApp requests.', 'success');
    } catch (error) {
      setStatus(error.message || 'Could not load analytics.', 'error');
    } finally {
      $('refreshButton').disabled = false;
    }
  }

  $('dateRange').addEventListener('change', loadData);
  $('refreshButton').addEventListener('click', loadData);
  loadData();
})();
