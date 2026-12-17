// All equations of the slides and the report, written once in LaTeX. equations.py turns them into Office equations.
import { writeFileSync } from 'node:fs'
import katex from 'katex'
const EQ = {
  stack: String.raw`V[i,j,k]=S_k[i,j]`,
  affine: String.raw`\begin{pmatrix}x\\y\\z\\1\end{pmatrix}=A\begin{pmatrix}i\\j\\k\\1\end{pmatrix}`,
  trilinear: String.raw`V(\mathbf{p})=\sum_{a,b,c\in\{0,1\}}V_{abc}\,u_a\,v_b\,w_c`,
  weights: String.raw`u_1=u,\text{~~~}u_0=1-u`,
  ray: String.raw`\mathbf{p}(t)=\mathbf{e}+t\,\mathbf{r}`,
  integral: String.raw`I=\int_0^{D}c(t)\,\tau(t)\,e^{-\int_0^t\tau(s)\,ds}\,dt`,
  color: String.raw`C\leftarrow C+(1-\alpha)\,\alpha_i\,c_i`,
  alpha: String.raw`\alpha\leftarrow\alpha+(1-\alpha)\,\alpha_i`,
  window: String.raw`x=\frac{V(\mathbf{p})-w_{\text{low}}}{w_{\text{high}}-w_{\text{low}}}`,
  gradient: String.raw`g\approx\log\left|\nabla V\right|,\text{~~~}0\le g\le 1`,
  gradop: String.raw`\alpha'=\alpha\,g^{8k}`,
  silhouette: String.raw`\alpha''=\begin{cases}\alpha'\left(1-\left|\mathbf{n}\cdot\mathbf{r}\right|\right)^{s}&\text{if~}\left|\mathbf{n}\cdot\mathbf{r}\right|\le 1-s\\0&\text{otherwise}\end{cases}`,
  field: String.raw`f(\mathbf{p})=\max\left(0,\;1-\frac{d(\mathbf{p})}{R}\right)`,
  strength: String.raw`F=a\cdot S\left(\max_t f(\mathbf{p}(t))\right)`,
  fade: String.raw`\alpha'''=\alpha''(1-F)\text{~~~if~~}t<t^{*}`,
  resblock: String.raw`\mathbf{y}=\sigma\left(N(W_2*\sigma(N(W_1*\mathbf{x})))+W_s*\mathbf{x}\right)`,
  norm: String.raw`N(x)=\gamma\,\frac{x-\mu}{\sqrt{\sigma_x^2+\varepsilon}}+\beta`,
  loss: String.raw`L=L_{\text{Dice}}+L_{\text{BCE}}`,
  dice: String.raw`L_{\text{Dice}}=1-\frac{1}{3}\sum_{r}\frac{2\sum_i p_{r,i}\,y_{r,i}+1}{\sum_i p_{r,i}+\sum_i y_{r,i}+1}`,
  bce: String.raw`L_{\text{BCE}}=-\frac{1}{3N}\sum_{r,i}\left[y_{r,i}\log p_{r,i}+(1-y_{r,i})\log(1-p_{r,i})\right]`,
  lr: String.raw`\eta(s)=\eta_0\cdot\min\left(\frac{s+1}{500},\;\frac{1+\cos(\pi s/20000)}{2}\right)`,
  zscore: String.raw`z=\frac{x-\mu_{\text{brain}}}{\sigma_{\text{brain}}}`,
  sigmoid: String.raw`p=\frac{1}{1+e^{-\ell}}`,
  threshold: String.raw`p>0.5\;\Leftrightarrow\;\ell>0`,
  volume: String.raw`\text{Volume}=\frac{N_{\text{voxels}}\cdot d_x\,d_y\,d_z}{1000}\;\text{cm}^3`,
  score: String.raw`\text{Dice}(A,B)=\frac{2\left|A\cap B\right|}{\left|A\right|+\left|B\right|}`,
}
const mathml = Object.fromEntries(Object.entries(EQ).map(([k, tex]) => [k, katex.renderToString(tex, { output: 'mathml', displayMode: true }).match(/<math[\s\S]*<\/math>/)[0].replace(/<annotation[\s\S]*?<\/annotation>/, '')]))
writeFileSync('figures/mathml.json', JSON.stringify({ mathml, tex: EQ }))
