const terms = __CLI__.args?.terms;
if (!Array.isArray(terms) || !terms.length) throw new Error('provide a nonempty list of catalog queries');
const system = await eda.lib_LibrariesList.getSystemLibraryUuid();

async function query(term) {
  try {
    const candidates = /^C\d+$/.test(term)
      ? await eda.lib_Device.getByLcscIds([term], system, true)
      : await eda.lib_Device.search(term, undefined, undefined, undefined, 5, 1);
    return {
      term,
      devices: candidates.map(item => {
        const props = item.otherProperty || {};
        return {
          library: item.libraryUuid || system, uuid: item.uuid, name: item.name,
          manufacturer: item.manufacturer || props.Manufacturer,
          mpn: item.manufacturerId || props['Manufacturer Part'] || item.name,
          lcsc: item.supplierId || props['Supplier Part'],
          symbol: item.symbolUuid || item.symbol?.uuid,
          footprint: item.footprintUuid || item.footprint?.uuid,
          package: item.footprintName || props['Supplier Footprint'],
          classification: props['JLCPCB Part Class'],
          value: props.Value, description: item.description,
        };
      }),
    };
  } catch (error) {
    return { term, devices: [], error: String(error) };
  }
}

const results = [];
for (let i = 0; i < terms.length; i += 5) {
  results.push(...await Promise.all(terms.slice(i, i + 5).map(query)));
}
return { source: 'LIB_Device', results };
