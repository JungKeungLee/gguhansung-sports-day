export function gameCanvas() {
  // Phaser.AUTO rejects a supplied canvas. Probe the actual game canvas once.
  let canvas = document.createElement('canvas');
  let webgl = false;
  try {
    const context = canvas.getContext('webgl',{alpha:false,stencil:true,antialias:false,failIfMajorPerformanceCaveat:true});
    webgl = !!context && !context.isContextLost();
  } catch { /* GPU disabled by browser policy */ }
  if (!webgl) canvas = document.createElement('canvas');
  return { canvas, webgl };
}
