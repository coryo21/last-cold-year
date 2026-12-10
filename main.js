import * as d3 from 'https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm';

const YEARS = d3.range(1961, 2025);
const WIDTH = 960;

const NAMES = {
  'China, P.R.: Hong Kong': 'Hong Kong',
  'China, P.R.: Macao': 'Macao',
  'China, P.R.: Mainland': 'China',
  'Congo, Dem. Rep. of the': 'Democratic Republic of the Congo',
  'Congo, Rep. of': 'Republic of the Congo',
  "Korea, Dem. People's Rep. of": 'North Korea',
  'Korea, Rep. of': 'South Korea',
  'Guiana, French': 'French Guiana',
  'Central African Rep.': 'Central African Republic',
  'Czech Rep.': 'Czech Republic',
  'Dominican Rep.': 'Dominican Republic',
  'Kyrgyz Rep.': 'Kyrgyzstan',
  "Lao People's Dem. Rep.": 'Laos',
  'Slovak Rep.': 'Slovakia',
  'Syrian Arab Rep.': 'Syria',
};

const color = d3
  .scaleDiverging()
  .domain([-2.5, 0, 2.5])
  .interpolator((t) => d3.interpolateRdBu(1 - t))
  .clamp(true);

const formatChange = d3.format('+.2f');
const tooltip = document.getElementById('tooltip');

function cleanName(raw) {
  const name = raw.trim();
  return NAMES[name] ?? name.split(',')[0];
}

async function loadData() {
  const rows = await d3.csv('data/temperature.csv');
  return rows
    .filter((row) => !row.ISO3.endsWith('TMP') && row.ISO3 !== 'WLD')
    .map((row) => {
      const values = YEARS.map((year) => (row[year] ? +row[year] : null));
      const coldYears = YEARS.filter((year, i) => values[i] !== null && values[i] < 0);
      return {
        iso: row.ISO3,
        name: cleanName(row.Country),
        values,
        coldYears,
        lastCold: d3.max(coldYears) ?? 0,
        recent: d3.mean(values.slice(-10).filter((v) => v !== null)),
      };
    });
}

function showTooltip(event, title, body) {
  document.getElementById('tooltip-title').textContent = title;
  document.getElementById('tooltip-body').textContent = body;
  tooltip.hidden = false;
  const flip = event.clientX > window.innerWidth - 260;
  tooltip.style.left = flip ? '' : `${event.clientX + 14}px`;
  tooltip.style.right = flip ? `${window.innerWidth - event.clientX + 14}px` : '';
  tooltip.style.top = `${event.clientY + 14}px`;
}

function hideTooltip() {
  tooltip.hidden = true;
}

function listNames(names) {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function renderGuess(countries) {
  const counts = YEARS.map((year, i) => {
    const reporting = countries.filter((c) => c.values[i] !== null);
    const cold = reporting.filter((c) => c.values[i] < 0);
    return { year, cold: cold.length, total: reporting.length, names: cold.map((c) => c.name) };
  });
  const answer = d3.max(counts.filter((d) => d.cold > 0), (d) => d.year);
  const answerNames = counts.find((d) => d.year === answer).names;

  const height = 380;
  const margin = { top: 40, right: 20, bottom: 30, left: 50 };
  const svg = d3.select('#cold-chart');

  const x = d3.scaleBand().domain(YEARS).range([margin.left, WIDTH - margin.right]).padding(0.15);
  const y = d3
    .scaleLinear()
    .domain([0, d3.max(counts, (d) => d.cold)])
    .nice()
    .range([height - margin.bottom, margin.top]);

  svg
    .append('g')
    .attr('class', 'gridlines')
    .attr('transform', `translate(${margin.left}, 0)`)
    .call(d3.axisLeft(y).tickFormat('').tickSize(-(WIDTH - margin.left - margin.right)));

  svg
    .append('g')
    .attr('transform', `translate(0, ${height - margin.bottom})`)
    .call(d3.axisBottom(x).tickValues(YEARS.filter((year) => year % 5 === 0)).tickSizeOuter(0));

  svg.append('g').attr('transform', `translate(${margin.left}, 0)`).call(d3.axisLeft(y));

  svg
    .append('text')
    .attr('class', 'axis-label')
    .attr('x', margin.left - 34)
    .attr('y', margin.top - 24)
    .text('Countries with a colder than normal year');

  const bars = svg.append('g').attr('class', 'bars hidden');
  bars
    .selectAll('rect')
    .data(counts)
    .join('rect')
    .attr('x', (d) => x(d.year))
    .attr('y', (d) => y(d.cold))
    .attr('width', x.bandwidth())
    .attr('height', (d) => y(0) - y(d.cold))
    .on('mousemove', (event, d) =>
      showTooltip(event, d.year, `${d.cold} of ${d.total} countries were colder than normal`),
    )
    .on('mouseleave', hideTooltip);

  const center = (year) => x(year) + x.bandwidth() / 2;

  const answerMarker = svg.append('g').attr('class', 'answer-marker hidden');
  answerMarker
    .append('line')
    .attr('x1', center(answer))
    .attr('x2', center(answer))
    .attr('y1', y(0))
    .attr('y2', margin.top + 60);
  answerMarker
    .append('text')
    .attr('x', center(answer) - 6)
    .attr('y', margin.top + 70)
    .attr('text-anchor', 'end')
    .text(`${answer} was the last cold year anywhere`);
  answerMarker
    .append('text')
    .attr('x', center(answer) - 6)
    .attr('y', margin.top + 88)
    .attr('text-anchor', 'end')
    .style('font-weight', 400)
    .text('Zero countries every year since');

  const guessMarker = svg.append('g').attr('class', 'guess-marker');
  guessMarker.append('line').attr('y1', y(0)).attr('y2', margin.top - 4);
  guessMarker.append('text').attr('y', margin.top - 10);

  const slider = document.getElementById('guess-slider');
  const output = document.getElementById('guess-year');
  const result = document.getElementById('guess-result');
  const button = document.getElementById('reveal');
  let revealed = false;

  function update() {
    const guess = +slider.value;
    output.textContent = guess;
    guessMarker.select('line').attr('x1', center(guess)).attr('x2', center(guess));
    guessMarker
      .select('text')
      .attr('x', center(guess))
      .attr('text-anchor', guess > 2015 ? 'end' : guess < 1968 ? 'start' : 'middle')
      .text(`Your guess ${guess}`);

    if (!revealed) return;
    const gap = Math.abs(answer - guess);
    const years = gap === 1 ? 'year' : 'years';
    let verdict = `You guessed ${guess}, and that is exactly right.`;
    if (guess < answer) {
      verdict = `You guessed ${guess}. Cold years kept happening for another ${gap} ${years} after that.`;
    } else if (guess > answer) {
      verdict = `You guessed ${guess}. By then the last cold year was already ${gap} ${years} in the past.`;
    }
    result.textContent = `${verdict} The last colder than normal years anywhere were in ${answer}, in ${listNames(answerNames)}. Since then the count has been zero every single year.`;
  }

  slider.addEventListener('input', update);
  button.addEventListener('click', () => {
    revealed = true;
    bars.classed('hidden', false);
    answerMarker.classed('hidden', false);
    button.disabled = true;
    button.textContent = 'Answer shown';
    update();
  });
  update();
}

function renderLegend() {
  const svg = d3.select('#legend');
  const steps = d3.range(-2.5, 2.51, 0.25);
  const cell = 16;
  const left = 20;

  svg
    .selectAll('rect')
    .data(steps)
    .join('rect')
    .attr('x', (d, i) => left + i * cell)
    .attr('y', 4)
    .attr('width', cell)
    .attr('height', 14)
    .attr('fill', (d) => color(d));

  svg
    .selectAll('text.tick')
    .data([-2, -1, 0, 1, 2])
    .join('text')
    .attr('class', 'tick')
    .attr('x', (d) => left + ((d + 2.5) / 0.25 + 0.5) * cell)
    .attr('y', 32)
    .attr('text-anchor', 'middle')
    .text((d) => (d > 0 ? `+${d}` : d));

  svg
    .append('text')
    .attr('class', 'axis-label')
    .attr('x', left + steps.length * cell + 12)
    .attr('y', 16)
    .text('°C compared with the 1951 to 1980 average for that country');
}

function renderLifetime(countries, onSelect) {
  const sorted = d3.sort(countries, (a, b) => a.lastCold - b.lastCold || d3.ascending(a.name, b.name));
  const byName = new Map(sorted.map((c) => [c.name.toLowerCase(), c]));

  d3.select('#country-list')
    .selectAll('option')
    .data(d3.sort(countries, (c) => c.name))
    .join('option')
    .attr('value', (c) => c.name);

  const margin = { top: 22, right: 108, bottom: 24, left: 20 };
  const rowHeight = 3;
  const gridHeight = sorted.length * rowHeight;
  const x = d3.scaleBand().domain(YEARS).range([margin.left, WIDTH - margin.right]);
  const decadeTicks = YEARS.filter((year) => year % 10 === 0);

  const grid = d3
    .select('#grid')
    .attr('viewBox', `0 0 ${WIDTH} ${margin.top + gridHeight + margin.bottom}`);

  grid
    .append('g')
    .attr('transform', `translate(0, ${margin.top})`)
    .call(d3.axisTop(x).tickValues(decadeTicks).tickSizeOuter(0));

  const cells = sorted.flatMap((country, row) =>
    YEARS.map((year, i) => ({ country, row, year, value: country.values[i] })),
  );

  const describe = (d) =>
    d.value === null ? 'No data' : `${formatChange(d.value)} °C compared with normal`;

  grid
    .append('g')
    .attr('class', 'cells')
    .selectAll('rect')
    .data(cells)
    .join('rect')
    .attr('x', (d) => x(d.year))
    .attr('y', (d) => margin.top + d.row * rowHeight)
    .attr('width', x.bandwidth())
    .attr('height', rowHeight)
    .attr('fill', (d) => (d.value === null ? '#e6e6e6' : color(d.value)))
    .on('mousemove', (event, d) => showTooltip(event, `${d.country.name}, ${d.year}`, describe(d)))
    .on('mouseleave', hideTooltip)
    .on('click', (event, d) => {
      searchInput.value = d.country.name;
      selected = d.country;
      update();
    });

  const beforeBirth = grid
    .append('rect')
    .attr('class', 'before-birth')
    .attr('x', margin.left)
    .attr('y', margin.top)
    .attr('height', gridHeight);

  const birthMarker = grid.append('g').attr('class', 'birth-marker');
  birthMarker.append('line').attr('y1', margin.top).attr('y2', margin.top + gridHeight + 6);
  birthMarker.append('text').attr('y', margin.top + gridHeight + 20);

  const rowHighlight = grid
    .append('rect')
    .attr('class', 'row-highlight')
    .attr('x', margin.left - 2)
    .attr('width', WIDTH - margin.left - margin.right + 4)
    .attr('height', rowHeight + 4);

  const rowLabel = grid
    .append('text')
    .attr('class', 'row-label')
    .attr('x', WIDTH - margin.right + 8)
    .attr('dominant-baseline', 'middle');

  const stripe = d3.select('#stripe');
  const stripeTop = 8;
  const stripeHeight = 56;
  stripe
    .append('g')
    .attr('transform', `translate(0, ${stripeTop + stripeHeight})`)
    .call(d3.axisBottom(x).tickValues(decadeTicks).tickSizeOuter(0));
  const stripeCells = stripe.append('g').attr('class', 'cells');
  const stripeLabel = stripe
    .append('text')
    .attr('class', 'row-label')
    .attr('x', WIDTH - margin.right + 8)
    .attr('y', stripeTop + stripeHeight / 2)
    .attr('dominant-baseline', 'middle');

  const birthInput = document.getElementById('birth-year');
  const searchInput = document.getElementById('country-search');
  const summary = document.getElementById('life-summary');
  let selected = byName.get(searchInput.value.toLowerCase()) ?? sorted[0];

  function coldSince(country, birth) {
    return country.coldYears.filter((year) => year >= birth).length;
  }

  function update() {
    const birth = Math.min(2024, Math.max(1961, Math.round(+birthInput.value) || 1961));
    const row = sorted.indexOf(selected);
    const shortName = selected.name.length > 15 ? `${selected.name.slice(0, 14)}…` : selected.name;

    beforeBirth.attr('width', x(birth) - margin.left);
    birthMarker.select('line').attr('x1', x(birth)).attr('x2', x(birth));
    birthMarker
      .select('text')
      .attr('x', x(birth))
      .attr('text-anchor', birth > 2012 ? 'end' : 'start')
      .text(`Born ${birth}`);
    rowHighlight.attr('y', margin.top + row * rowHeight - 2);
    rowLabel.attr('y', margin.top + row * rowHeight + rowHeight / 2).text(`◀ ${shortName}`);
    stripeLabel.text(shortName);
    onSelect(selected);

    stripeCells
      .selectAll('rect')
      .data(YEARS.map((year, i) => ({ country: selected, year, value: selected.values[i] })))
      .join('rect')
      .attr('x', (d) => x(d.year))
      .attr('y', stripeTop)
      .attr('width', x.bandwidth())
      .attr('height', stripeHeight)
      .attr('fill', (d) => (d.value === null ? '#e6e6e6' : color(d.value)))
      .classed('faded', (d) => d.year < birth)
      .on('mousemove', (event, d) => showTooltip(event, `${d.country.name}, ${d.year}`, describe(d)))
      .on('mouseleave', hideTooltip);

    const lived = YEARS.filter((year, i) => year >= birth && selected.values[i] !== null).length;
    const cold = selected.coldYears.filter((year) => year >= birth);
    if (lived === 0) {
      summary.textContent = `There is no data for ${selected.name} since ${birth}.`;
      return;
    }
    const count = cold.length === 1 ? '1 colder than normal year' : `${cold.length} colder than normal years`;
    const last = cold.length
      ? `The last one was ${d3.max(cold)}.`
      : 'Every year of your life there has been warmer than normal.';
    const older = birth > 1961 ? ` Someone born there in 1961 has seen ${coldSince(selected, 1961)}.` : '';
    summary.textContent = `Born in ${birth} in ${selected.name}, you have lived through ${count} out of ${lived}. ${last}${older}`;
  }

  birthInput.addEventListener('input', update);
  searchInput.addEventListener('input', () => {
    const query = searchInput.value.trim().toLowerCase();
    if (!query) return;
    const match =
      byName.get(query) ??
      sorted.find((c) => c.name.toLowerCase().startsWith(query)) ??
      sorted.find((c) => c.name.toLowerCase().includes(query));
    if (match) {
      selected = match;
      update();
    }
  });
  update();
}

function renderUnequal(countries) {
  const ranked = d3.sort(
    countries.filter((c) => c.recent !== undefined),
    (c) => c.recent,
  );
  const height = 420;
  const margin = { top: 30, right: 30, bottom: 40, left: 50 };
  const svg = d3.select('#warming-chart');
  const result = document.getElementById('brush-result');
  const formatAverage = d3.format('+.1f');

  const x = d3
    .scaleLinear()
    .domain([-1, ranked.length])
    .range([margin.left, WIDTH - margin.right]);
  const y = d3
    .scaleLinear()
    .domain([0, d3.max(ranked, (c) => c.recent)])
    .nice()
    .range([height - margin.bottom, margin.top]);

  svg
    .append('g')
    .attr('class', 'gridlines')
    .attr('transform', `translate(${margin.left}, 0)`)
    .call(d3.axisLeft(y).tickFormat('').tickSize(-(WIDTH - margin.left - margin.right)));

  svg
    .append('g')
    .attr('transform', `translate(${margin.left}, 0)`)
    .call(d3.axisLeft(y).tickFormat((d) => (d === 0 ? '0' : `+${d}`)));

  svg
    .append('text')
    .attr('class', 'axis-label')
    .attr('x', margin.left - 34)
    .attr('y', margin.top - 14)
    .text('°C above normal, average for 2015 to 2024');

  svg
    .append('text')
    .attr('class', 'axis-label')
    .attr('x', margin.left)
    .attr('y', height - 10)
    .text('← warmed the least');
  svg
    .append('text')
    .attr('class', 'axis-label')
    .attr('x', WIDTH - margin.right)
    .attr('y', height - 10)
    .attr('text-anchor', 'end')
    .text('warmed the most →');

  const zero = svg.append('g').attr('class', 'zero-line');
  zero
    .append('line')
    .attr('x1', margin.left)
    .attr('x2', WIDTH - margin.right)
    .attr('y1', y(0))
    .attr('y2', y(0));
  zero
    .append('text')
    .attr('x', WIDTH - margin.right)
    .attr('y', y(0) - 8)
    .attr('text-anchor', 'end')
    .text('Normal. No country is at or below this line');

  const median = d3.median(ranked, (c) => c.recent);
  const medianLine = svg.append('g').attr('class', 'median-line');
  medianLine
    .append('line')
    .attr('x1', margin.left)
    .attr('x2', WIDTH - margin.right)
    .attr('y1', y(median))
    .attr('y2', y(median));
  medianLine
    .append('text')
    .attr('x', margin.left + 6)
    .attr('y', y(median) - 6)
    .text(`Half of all countries are above ${formatAverage(median)} °C`);

  const dots = svg
    .append('g')
    .attr('class', 'dots')
    .selectAll('circle')
    .data(ranked)
    .join('circle')
    .attr('cx', (d, i) => x(i))
    .attr('cy', (d) => y(d.recent))
    .attr('r', 4.5)
    .attr('fill', (d) => color(d.recent))
    .on('mousemove', (event, d) =>
      showTooltip(event, d.name, `${formatChange(d.recent)} °C above normal, 2015 to 2024`),
    )
    .on('mouseleave', hideTooltip);

  const labels = svg.append('g').attr('class', 'dot-labels');
  const callouts = [ranked[0], ranked.find((c) => c.name === 'Austria'), ranked.at(-1)];
  labels
    .selectAll('text')
    .data(callouts)
    .join('text')
    .attr('x', (d) => x(ranked.indexOf(d)) + (d === ranked[0] ? 10 : -10))
    .attr('y', (d) => y(d.recent) + (d === ranked[0] ? 18 : -14))
    .attr('text-anchor', (d) => (d === ranked[0] ? 'start' : 'end'))
    .text((d) => `${d.name} ${formatAverage(d.recent)}`);

  const picked = svg.append('g').attr('class', 'picked');
  picked.append('circle').attr('r', 9);
  picked.append('text').attr('text-anchor', 'middle');

  function brushed(event) {
    const selection = event.selection;
    dots.classed('selected', (d, i) => isSelected(selection, i, d));
    const group = ranked.filter((d, i) => isSelected(selection, i, d));
    if (group.length === 0) {
      result.textContent = 'Drag across a group of dots to see which countries are in it.';
      return;
    }
    const names = group.map((c) => c.name);
    const shown = names.length > 24 ? `${names.slice(0, 24).join(', ')} and ${names.length - 24} more` : listNames(names);
    const noun = group.length === 1 ? 'country' : 'countries';
    result.textContent = `You selected ${group.length} ${noun} that averaged ${formatAverage(d3.mean(group, (c) => c.recent))} °C above normal. ${shown}.`;
  }

  function isSelected(selection, i, d) {
    if (!selection) return false;
    const [[x0, y0], [x1, y1]] = selection;
    return x(i) >= x0 && x(i) <= x1 && y(d.recent) >= y0 && y(d.recent) <= y1;
  }

  svg.call(d3.brush().extent([[margin.left, margin.top], [WIDTH - margin.right, height - margin.bottom]]).on('start brush end', brushed));
  svg.selectAll('.dots, .dot-labels, .picked').raise();

  return (country) => {
    const i = ranked.indexOf(country);
    picked.attr('hidden', i < 0 ? true : null);
    if (i < 0) return;
    picked.select('circle').attr('cx', x(i)).attr('cy', y(country.recent));
    picked
      .select('text')
      .attr('x', Math.min(WIDTH - 90, Math.max(110, x(i))))
      .attr('y', y(country.recent) - 18)
      .text(`${country.name} ${formatAverage(country.recent)}`);
  };
}

function renderSummaryBars(selector, data, label, describe) {
  const height = 300;
  const margin = { top: 40, right: 20, bottom: 30, left: 50 };
  const svg = d3.select(selector);

  const x = d3
    .scaleBand()
    .domain(data.map((d) => d.label))
    .range([margin.left, WIDTH - margin.right])
    .padding(0.3);
  const y = d3
    .scaleLinear()
    .domain([0, d3.max(data, (d) => d.value)])
    .nice()
    .range([height - margin.bottom, margin.top]);

  svg
    .append('g')
    .attr('class', 'gridlines')
    .attr('transform', `translate(${margin.left}, 0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat('').tickSize(-(WIDTH - margin.left - margin.right)));

  svg
    .append('g')
    .attr('transform', `translate(0, ${height - margin.bottom})`)
    .call(d3.axisBottom(x).tickSizeOuter(0));

  svg.append('g').attr('transform', `translate(${margin.left}, 0)`).call(d3.axisLeft(y).ticks(5));

  svg
    .append('text')
    .attr('class', 'axis-label')
    .attr('x', margin.left - 34)
    .attr('y', margin.top - 24)
    .text(label);

  svg
    .append('g')
    .attr('class', 'bars')
    .selectAll('rect')
    .data(data)
    .join('rect')
    .attr('x', (d) => x(d.label))
    .attr('y', (d) => y(d.value))
    .attr('width', x.bandwidth())
    .attr('height', (d) => y(0) - y(d.value))
    .on('mousemove', (event, d) => showTooltip(event, d.label, describe(d)))
    .on('mouseleave', hideTooltip);
}

function renderTakeaway(countries) {
  const coldCount = (i) => countries.filter((c) => c.values[i] !== null && c.values[i] < 0).length;
  const lastYear = d3.max(YEARS.filter((year, i) => coldCount(i) > 0));
  const since = d3.sum(YEARS.map((year, i) => (year > lastYear ? coldCount(i) : 0)));
  const latest = countries.map((c) => c.values[YEARS.length - 1]).filter((v) => v !== null);
  const above = latest.filter((v) => v > 1).length / latest.length;
  const median = d3.median(countries, (c) => c.recent);

  document.getElementById('stat-last').textContent = lastYear;
  document.getElementById('stat-since').textContent = since;
  document.getElementById('stat-above').textContent = d3.format('.0%')(above);
  document.getElementById('stat-median').textContent = `${d3.format('+.1f')(median)} °C`;

  const lastIndex = YEARS.indexOf(lastYear);
  const lastNames = countries
    .filter((c) => c.values[lastIndex] !== null && c.values[lastIndex] < 0)
    .map((c) => c.name);
  const yearsSince = YEARS.filter((year) => year > lastYear);
  const recents = countries.map((c) => c.recent).filter((v) => v !== undefined);
  const formatDegrees = d3.format('+.1f');

  document.getElementById('note-last').textContent = listNames(lastNames);
  document.getElementById('note-since').textContent = `${yearsSince.length} years in a row with none`;
  document.getElementById('note-above').textContent =
    `${latest.filter((v) => v > 1).length} of ${latest.length} countries`;
  document.getElementById('note-median').textContent =
    `Lowest ${formatDegrees(d3.min(recents))}, highest ${formatDegrees(d3.max(recents))}`;

  const miniX = d3.scaleBand().domain(YEARS).range([0, 200]).padding(0.1);
  const miniY = d3.scaleLinear().domain([0, d3.max(YEARS, (year, i) => coldCount(i))]).range([40, 2]);
  d3.select('#mini-last')
    .selectAll('rect')
    .data(YEARS)
    .join('rect')
    .attr('x', (year) => miniX(year))
    .attr('y', (year, i) => miniY(coldCount(i)))
    .attr('width', miniX.bandwidth())
    .attr('height', (year, i) => 40 - miniY(coldCount(i)));

  const boxX = d3.scaleBand().domain(yearsSince).range([0, 200]).padding(0.2);
  d3.select('#mini-since')
    .selectAll('rect')
    .data(yearsSince)
    .join('rect')
    .attr('class', 'empty')
    .attr('x', (year) => boxX(year))
    .attr('y', 20 - boxX.bandwidth() / 2)
    .attr('width', boxX.bandwidth())
    .attr('height', boxX.bandwidth());

  const meter = d3.select('#mini-above');
  meter.append('rect').attr('class', 'track').attr('y', 14).attr('width', 200).attr('height', 12);
  meter.append('rect').attr('y', 14).attr('width', 200 * above).attr('height', 12);

  const stripX = d3.scaleLinear().domain([0, d3.max(recents)]).nice().range([4, 196]);
  const strip = d3.select('#mini-median');
  strip
    .selectAll('circle')
    .data(recents)
    .join('circle')
    .attr('cx', (v) => stripX(v))
    .attr('cy', 20)
    .attr('r', 4);
  strip
    .append('line')
    .attr('x1', stripX(median))
    .attr('x2', stripX(median))
    .attr('y1', 4)
    .attr('y2', 36);

  const decades = d3.range(1961, 2025, 10).map((start) => {
    const end = Math.min(start + 9, 2024);
    const cells = countries.flatMap((c) =>
      c.values.filter((v, i) => YEARS[i] >= start && YEARS[i] <= end && v !== null),
    );
    const cold = cells.filter((v) => v < 0).length;
    return { label: `${start} to ${end}`, value: (100 * cold) / cells.length, cold, total: cells.length };
  });
  renderSummaryBars(
    '#decade-chart',
    decades,
    'Percent of country years colder than normal',
    (d) => `${d3.format('.1f')(d.value)}% (${d.cold} of ${d.total} country years)`,
  );

  const groups = [
    { label: 'None in the data', value: countries.filter((c) => c.lastCold === 0).length },
    ...d3.range(1960, 2020, 10).map((start) => ({
      label: `${start}s`,
      value: countries.filter((c) => c.lastCold >= start && c.lastCold < start + 10).length,
    })),
  ];
  renderSummaryBars(
    '#lastcold-chart',
    groups,
    'Number of countries',
    (d) => `${d.value} countries had their last cold year here`,
  );
}

const countries = await loadData();
renderGuess(countries);
renderLegend();
const showPicked = renderUnequal(countries);
renderLifetime(countries, showPicked);
renderTakeaway(countries);
