// Publicerar dist/ till grenen gh-pages (GitHub Pages: "Deploy from a branch").
// Körs med: npm run deploy
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const run = (cmd, cwd = 'dist') => execSync(cmd, { cwd, stdio: 'inherit' });
const remote = execSync('git remote get-url origin').toString().trim();
const user = (k) => execSync(`git config user.${k}`).toString().trim();

writeFileSync('dist/.nojekyll', '');
run('git init -q -b gh-pages');
run(`git config user.name "${user('name')}"`);
run(`git config user.email "${user('email')}"`);
run('git add -A');
run(`git commit -q -m "Publicera ${new Date().toISOString()}"`);
run(`git push -f -q ${remote} gh-pages`);
console.log('Publicerat till gh-pages.');
