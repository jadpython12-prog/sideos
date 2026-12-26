function normalize(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function category(name, target = '', steamShortcut = false) {
  const title = normalize(name);
  const executable = normalize(String(target).split(/[\\/]/).pop().replace(/\.exe$/i, ''));
  const labels = [title, executable];
  const matches = pattern => labels.some(label => pattern.test(label));
  // Recognize the application itself before considering its distribution platform.
  if (matches(/\b(blender|paint net|paintdotnet|photoshop|illustrator|figma|krita|davinci|resolve|gimp|godot|unity|aseprite|inkscape|obs studio|unreal engine)\b/)) return 'Creative';
  if (matches(/\b(discord|slack|telegram|whatsapp|messenger|teams|signal|zoom|skype|chatgpt)\b/)) return 'Chatting';
  if (matches(/\b(visual studio code|vscode|visual studio|code|office|word|excel|powerpoint|notion|obsidian|calendar|libreoffice|notepad|todoist)\b/)) return 'Productive';
  if (matches(/\b(unreal|ue4|ue5)\b/)) return 'UE Games';
  if (steamShortcut || /[\\/]steamapps[\\/]common[\\/]/i.test(target)) return 'Steam Games';
  return 'Other';
}

module.exports = { category };
