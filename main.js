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

function renderLifetime(countries) {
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

const countries = await loadData();
renderGuess(countries);
renderLegend();
renderLifetime(countries);
