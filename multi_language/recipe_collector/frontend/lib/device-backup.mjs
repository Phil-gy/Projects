/** Export recipe preferences/drafts only, never authentication or session hints. @param {Storage} storage */
export function exportDeviceData(storage) {
  const data = {};
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key || !/^(?:recipe-(?:favorite|last-cooked|my-notes|cooking|portions|edit-draft)-\d+|recipe-add-draft)$/.test(key)) continue;
    const value = storage.getItem(key);
    try { data[key] = JSON.parse(value || "null"); }
    catch { data[key] = value; } // Last-cooked timestamps from earlier versions are plain ISO strings.
  }
  return data;
}
