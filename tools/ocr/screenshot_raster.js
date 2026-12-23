// Host approximation of ScreenshotOcr.prepare for a synthetic Chromium PNG.
// Canvas and Android bitmap interpolation or colour rounding may differ.
async (png) => {
  const src = new Image();
  src.src = 'data:image/png;base64,' + png;
  await src.decode();
  const {width:w, height:h} = src;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d', {willReadFrequently: true});
  context.drawImage(src, 0, 0);
  const pixels = context.getImageData(0, 0, w, h).data;
  let count = 0;
  for (let y = 1; y < 64; y += 2) {
    for (let x = 1; x < 64; x += 2) {
      const i = 4 * (Math.floor(y*h/64)*w + Math.floor(x*w/64));
      const luma = 77*pixels[i] + 150*pixels[i+1] + 29*pixels[i+2];
      if (pixels[i+3] >= 128 && luma < 128*256) ++count;
    }
  }
  const dark = count > 512;
  const scale = Math.min(2, Math.max(1,1320/w), 3600/Math.max(w,h), Math.sqrt(5000000/(w*h)));
  const width = Math.max(1, Math.floor(scale*w)), height = Math.max(1, Math.floor(scale*h));
  canvas.width = width + 48;
  canvas.height = height + 48;
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(src, 24, 24, width, height);
  const image = context.getImageData(24, 24, width, height);
  const data = image.data;
  const gain = dark ? -1.12 : 1.12;
  const offset = dark ? 270 : -15;
  for (let i = 0; i < data.length; i += 4) {
    const value = (.299*data[i] + .587*data[i+1] + .114*data[i+2])*gain + offset;
    data[i] = data[i+1] = data[i+2] = value;
  }
  context.putImageData(image, 24, 24);
  return {dark, png: canvas.toDataURL().split(',')[1]};
}
