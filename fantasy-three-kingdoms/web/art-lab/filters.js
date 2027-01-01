import {filters} from './roster.js';

// Correct incomplete edge transparency without repainting or resampling the drawings.
const defs = document.getElementById('machao-alpha')?.parentElement;
if (defs) for (const [id,[slope,intercept]] of Object.entries(filters)) {
  const filter = document.getElementById('machao-alpha').cloneNode(true);
  filter.id = 'atlas-'+id;
  const alpha=filter.querySelector('feFuncA');
  alpha.setAttribute('slope', slope);
  alpha.setAttribute('intercept', intercept);
  defs.append(filter);
}
