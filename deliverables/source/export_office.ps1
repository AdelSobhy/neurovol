# Saves the presentation and the report as PDF with Microsoft Office, and optionally pictures of the slides.
param([string]$Pptx, [string]$Docx, [string]$Pictures)
if ($Pptx) {
  $app = New-Object -ComObject PowerPoint.Application
  $deck = $app.Presentations.Open($Pptx, $true, $false, $false)
  $deck.SaveAs([IO.Path]::ChangeExtension($Pptx, '.pdf'), 32)
  if ($Pictures) { $deck.Export($Pictures, 'PNG', 1600, 900) }
  $deck.Close()
  if ($app.Presentations.Count -eq 0) { $app.Quit() }
}
if ($Docx) {
  $word = New-Object -ComObject Word.Application
  $doc = $word.Documents.Open($Docx, $false, $false)
  foreach ($t in $doc.TablesOfContents) { $t.Update() }
  $doc.Save()  # keeps the filled table of contents
  $doc.ExportAsFixedFormat([IO.Path]::ChangeExtension($Docx, '.pdf'), 17)
  try { $doc.Close(0) } catch {}
  try { $word.Quit() } catch {}
}
