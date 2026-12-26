// Read the first icon group from a Windows executable's resource section.
function extractIcon(data) {
  try {
    const pe = data.readUInt32LE(0x3c);
    if (data.toString('ascii', pe, pe + 4) !== 'PE\0\0') return null;
    const sections = data.readUInt16LE(pe + 6);
    const optionalSize = data.readUInt16LE(pe + 20);
    const optional = pe + 24;
    const magic = data.readUInt16LE(optional);
    const resourceRva = data.readUInt32LE(optional + (magic === 0x20b ? 112 : 96) + 16);
    const table = optional + optionalSize;
    function offset(rva) {
      for (let i = 0; i < sections; i++) {
        const s = table + i * 40;
        const start = data.readUInt32LE(s + 12);
        const size = Math.max(data.readUInt32LE(s + 8), data.readUInt32LE(s + 16));
        if (rva >= start && rva < start + size) return data.readUInt32LE(s + 20) + rva - start;
      }
      throw new Error('Resource not found');
    }
    const root = offset(resourceRva);
    function entries(relative) {
      const p = root + relative;
      const count = data.readUInt16LE(p + 12) + data.readUInt16LE(p + 14);
      return Array.from({ length: count }, (_, i) => ({
        id: data.readUInt32LE(p + 16 + i * 8),
        value: data.readUInt32LE(p + 20 + i * 8)
      }));
    }
    function resource(type, id) {
      const kind = entries(0).find(e => e.id === type);
      if (!kind || !(kind.value & 0x80000000)) return null;
      const names = entries(kind.value & 0x7fffffff);
      const name = id == null ? names[0] : names.find(e => e.id === id);
      if (!name) return null;
      let value = name.value;
      for (let depth = 0; depth < 4 && (value & 0x80000000); depth++) {
        const child = entries(value & 0x7fffffff)[0];
        if (!child) return null;
        value = child.value;
      }
      const p = root + value;
      const start = offset(data.readUInt32LE(p));
      const size = data.readUInt32LE(p + 4);
      return data.subarray(start, start + size);
    }
    const group = resource(14);
    if (!group) return null;
    const count = group.readUInt16LE(4);
    const images = [];
    for (let i = 0; i < count; i++) {
      const p = 6 + i * 14;
      const image = resource(3, group.readUInt16LE(p + 12));
      if (image) images.push({ header: group.subarray(p, p + 12), image });
    }
    if (!images.length) return null;
    const png = images.filter(({ image }) => image.subarray(0, 8).toString('hex') === '89504e470d0a1a0a')
      .sort((a, b) => b.image.readUInt32BE(16) - a.image.readUInt32BE(16))[0];
    if (png) return { mime: 'image/png', data: png.image };
    const header = Buffer.alloc(6 + images.length * 16);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(images.length, 4);
    let position = header.length;
    images.forEach(({ header: entry, image }, i) => {
      const p = 6 + i * 16;
      entry.copy(header, p);
      header.writeUInt32LE(image.length, p + 8);
      header.writeUInt32LE(position, p + 12);
      position += image.length;
    });
    return { mime: 'image/x-icon', data: Buffer.concat([header, ...images.map(item => item.image)]) };
  } catch { return null; }
}
module.exports = { extractIcon };
