import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import presetEnv from 'postcss-preset-env';
import fs from 'fs';
import normalizeOpacity from './postcss-plugins/normalize-opacity.mjs';
import fixHostSelector from './postcss-plugins/fix-host-selector-transformation.mjs';

async function run() {
  const css = fs.readFileSync('src/app/globals.css', 'utf8');
  console.info('Starting PostCSS processing...');
  try {
    console.info('Testing PostCSS with Tailwind v4...');
    const processor = postcss([
      tailwind(),
      presetEnv({
        stage: 3,
        features: {
          'nesting-rules': false
        }
      }),
      normalizeOpacity(),
      fixHostSelector()
    ]);
    const _result = await processor.process(css, { from: 'src/app/globals.css' });
    
    console.info('PostCSS processed successfully.');
    // console.log(result.css);
  } catch (err) {
    console.error('Error during PostCSS processing:', err);
  }
}

run();
