const partCodes = __CLI__.args?.partCodes;
if (!Array.isArray(partCodes) || !partCodes.length || partCodes.some(code => !/^C\d+$/.test(code))) {
  throw new Error('Supply exact LCSC part codes.');
}

const library = await eda.lib_LibrariesList.getSystemLibraryUuid();

async function inspect(code) {
  const matches = await eda.lib_Device.getByLcscIds([code], library, true);
  const exact = matches.filter(item => (item.supplierId || item.otherProperty?.['Supplier Part']) === code);
  const items = [];
  for (const device of exact) {
    const libraryUuid = device.libraryUuid || library;
    const symbolUuid = device.symbolUuid || device.symbol?.uuid;
    const geometry = await eda.lib_Symbol.getGeometry(symbolUuid, libraryUuid);
    items.push({
      name: device.name,
      footprint: device.footprintName || device.otherProperty?.['Supplier Footprint'],
      packageUuid: device.footprintUuid || device.footprint?.uuid,
      geometry,
    });
  }
  return { code, items };
}

const results = [];
for (let index = 0; index < partCodes.length; index += 5) {
  results.push(...await Promise.all(partCodes.slice(index, index + 5).map(inspect)));
}
return results;
