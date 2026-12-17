// Replaces text boxes that contain "EQ:name" in a .pptx by real PowerPoint equations.
const fs = require('fs')
const path = require('path')
const JSZip = require('jszip')
const omml = JSON.parse(fs.readFileSync(path.join(__dirname, 'figures/omml.json'), 'utf8'))
const M = 'http://schemas.openxmlformats.org/officeDocument/2006/math'

const formula = (key) => {
  if (!omml[key]) throw new Error('unknown equation ' + key)
  return omml[key].replace(/<m:nor\/>|<m:nor m:val="[^"]*"\/>/g, '<m:sty m:val="p"/>').replace(/<m:argPr>[\s\S]*?<\/m:argPr>|<m:argPr\/>|<m:scrLvl[^>]*\/>/g, '').replace(/ xmlns:\w+="[^"]*"/g, '').replace(/^<m:oMathPara>|<\/m:oMathPara>$/g, '')
}
const plain = (key) => [...omml[key].matchAll(/<m:t[^>]*>([^<]*)<\/m:t>/g)].map((m) => m[1]).join('')

async function nativeEquations(file) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file))
  let count = 0
  for (const name of Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) {
    const xml = await zip.file(name).async('string')
    const out = xml.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?<a:t>EQ:(\w+)<\/a:t>[\s\S]*?<\/p:sp>/g, (shape, key) => {
      count++
      const size = shape.match(/<a:rPr[^>]* sz="(\d+)"/)[1]
      const fill = shape.match(/<a:rPr[\s\S]*?(<a:solidFill>[\s\S]*?<\/a:solidFill>)/)[1]
      const align = /<a:pPr[^>]* algn="ctr"/.test(shape) ? 'center' : 'left'
      const style = `<a:rPr lang="en-US" sz="${size}" i="1">${fill}<a:latin typeface="Cambria Math"/><a:ea typeface="Cambria Math"/></a:rPr>`
      const math = formula(key)
        .replace(/<m:r>(<m:rPr>[\s\S]*?<\/m:rPr>)?/g, (_, p = '') => `<m:r>${p}${p.includes('m:val="p"') ? style.replace(' i="1"', ' i="0"') : style}`)
        .replace(/<m:ctrlPr>[\s\S]*?<\/m:ctrlPr>|<m:ctrlPr\/>/g, '')
        .replace(/<m:(fPr|radPr|sSupPr|sSubPr|sSubSupPr|naryPr|dPr|funcPr|limLowPr|limUppPr|mPr|eqArrPr|accPr)>([\s\S]*?)<\/m:\1>/g, (_, t, body) => `<m:${t}>${body}<m:ctrlPr>${style}</m:ctrlPr></m:${t}>`)
      const paragraph = `<a:p><a:pPr algn="${align === 'center' ? 'ctr' : 'l'}"/><a14:m><m:oMathPara xmlns:m="${M}"><m:oMathParaPr><m:jc m:val="${align}"/></m:oMathParaPr>${math}</m:oMathPara></a14:m></a:p>`
      const simple = shape.replace(`EQ:${key}`, plain(key))
      return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" Requires="a14">${shape.replace(/<a:p>[\s\S]*<\/a:p>/, paragraph)}</mc:Choice><mc:Fallback>${simple}</mc:Fallback></mc:AlternateContent>`
    })
    zip.file(name, out)
  }
  for (const name of Object.keys(zip.files)) if (zip.files[name].dir) delete zip.files[name]
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
  return count
}
module.exports = { nativeEquations, formula, plain }
