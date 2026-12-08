/* Published Malaysian public holiday dates. Date keys are civil dates in Malaysia. */
(function (root) {
  'use strict';
  const regions = {
    JHR: 'Johor',
    KDH: 'Kedah',
    KTN: 'Kelantan',
    KUL: 'Kuala Lumpur',
    LBN: 'Labuan',
    MLK: 'Melaka',
    NSN: 'Negeri Sembilan',
    PHG: 'Pahang',
    PNG: 'Penang',
    PRK: 'Perak',
    PLS: 'Perlis',
    PJY: 'Putrajaya',
    SBH: 'Sabah',
    SWK: 'Sarawak',
    SGR: 'Selangor',
    TRG: 'Terengganu',
  };
  const all = Object.keys(regions);
  const except = (...excluded) => all.filter(code => !excluded.includes(code));
  const scope = {
    newYear: except('JHR', 'KDH', 'KTN', 'PLS', 'TRG'),
    israk: ['KDH', 'NSN', 'PLS', 'TRG'],
    territories: ['KUL', 'LBN', 'PJY'],
    thaipusam: ['JHR', 'KUL', 'NSN', 'PNG', 'PRK', 'PJY', 'SGR'],
    nuzul: except('JHR', 'KDH', 'MLK', 'NSN', 'SBH', 'SWK'),
    arafat: ['KTN', 'TRG'],
    hajiSecondDay: ['KDH', 'KTN', 'PLS', 'TRG'],
    kaamatan: ['LBN', 'SBH'],
    sunday: except('KDH', 'KTN', 'TRG'),
    deepavali: except('SWK'),
  };
  const agong = "Yang di-Pertuan Agong's Birthday";
  const aidilfitri = 'Hari Raya Aidilfitri';
  const aidiladha = 'Hari Raya Aidiladha';
  const maulidur = 'Maulidur Rasul';
  const kedahBirthday = "Sultan of Kedah's Birthday";
  const negeriBirthday = "Negeri Sembilan Ruler's Birthday";
  const holJohor = 'Hari Hol Sultan Iskandar';
  const source = 'https://www.kabinet.gov.my/hari-kelepasan-am/';
  const entries = {
    // BKPP 2026 calendar: https://www.kabinet.gov.my/storage/2025/08/HKA-2026.pdf
    // Additional Aidilfitri day: Federal Gazettes P.U. (B) 111 and 112, and Sabah and Sarawak gazettes.
    // State amendments include Kedah's revised birthday, Johor's 24 March and Sarawak's June substitutes.
    2026: [
      ['01-01', "New Year's Day", scope.newYear],
      ['01-14', negeriBirthday, ['NSN']],
      ['01-17', 'Israk and Mikraj', scope.israk],
      ['01-18', 'Israk and Mikraj (replacement)', ['TRG']],
      ['02-01', 'Thaipusam', [...scope.thaipusam, 'KDH']],
      ['02-01', 'Federal Territory Day', scope.territories],
      ['02-02', 'Thaipusam (replacement)', scope.thaipusam],
      ['02-02', 'Federal Territory Day (replacement)', scope.territories],
      ['02-17', 'Chinese New Year'],
      ['02-18', 'Chinese New Year (Day 2)'],
      ['02-19', 'Awal Ramadan', ['JHR', 'KDH']],
      ['02-20', 'Independence Declaration Day', ['MLK']],
      ['03-04', 'Installation of the Sultan of Terengganu', ['TRG']],
      ['03-07', 'Nuzul Al-Quran', scope.nuzul],
      ['03-08', 'Nuzul Al-Quran (replacement)', scope.arafat],
      ['03-20', 'Additional Hari Raya Aidilfitri holiday'],
      ['03-21', aidilfitri],
      ['03-22', aidilfitri + ' (Day 2)'],
      ['03-23', aidilfitri + ' (Day 3)', ['MLK']],
      ['03-23', aidilfitri + ' (replacement)', except('KDH', 'JHR', 'MLK')],
      ['03-23', "Sultan of Johor's Birthday", ['JHR']],
      ['03-24', aidilfitri + ' (replacement)', ['JHR']],
      ['03-30', "Sabah Governor's Birthday", ['SBH']],
      ['04-03', 'Good Friday', ['SBH', 'SWK']],
      ['04-26', "Sultan of Terengganu's Birthday", ['TRG']],
      ['05-01', 'Labour Day'],
      ['05-03', 'Labour Day (replacement)', ['KDH']],
      ['05-17', "Raja of Perlis's Birthday", ['PLS']],
      ['05-18', "Raja of Perlis's Birthday (replacement)", ['PLS']],
      ['05-22', 'Hari Hol Pahang', ['PHG']],
      ['05-26', 'Arafat Day', scope.arafat],
      ['05-27', aidiladha],
      ['05-28', aidiladha + ' (Day 2)', scope.hajiSecondDay],
      ['05-30', 'Pesta Kaamatan', scope.kaamatan],
      ['05-31', 'Pesta Kaamatan (Day 2)', scope.kaamatan],
      ['05-31', 'Wesak Day'],
      ['06-01', agong],
      ['06-01', 'Gawai Dayak', ['SWK']],
      ['06-02', 'Wesak Day (replacement)', scope.sunday.filter(code => code !== 'SWK')],
      ['06-02', 'Gawai Dayak (Day 2)', ['SWK']],
      ['06-03', 'Wesak Day (replacement)', ['SWK']],
      ['06-03', 'Pesta Kaamatan (replacement)', scope.kaamatan],
      ['06-04', 'Gawai Dayak (replacement)', ['SWK']],
      ['06-17', 'Awal Muharram'],
      ['07-05', kedahBirthday, ['KDH']],
      ['07-07', 'George Town World Heritage City Day', ['PNG']],
      ['07-11', "Penang Governor's Birthday", ['PNG']],
      ['07-21', holJohor, ['JHR']],
      ['07-22', 'Sarawak Day', ['SWK']],
      ['07-31', "Sultan of Pahang's Birthday", ['PHG']],
      ['08-24', "Melaka Governor's Birthday", ['MLK']],
      ['08-25', maulidur],
      ['08-31', 'Merdeka Day'],
      ['09-16', 'Malaysia Day'],
      ['09-29', "Sultan of Kelantan's Birthday", ['KTN']],
      ['09-30', "Sultan of Kelantan's Birthday (Day 2)", ['KTN']],
      ['10-10', "Sarawak Governor's Birthday", ['SWK']],
      ['11-06', "Sultan of Perak's Birthday", ['PRK']],
      ['11-08', 'Deepavali', scope.deepavali],
      ['11-09', 'Deepavali (replacement)', scope.sunday.filter(code => code !== 'SWK')],
      ['12-11', "Sultan of Selangor's Birthday", ['SGR']],
      ['12-24', 'Christmas Eve', ['SBH']],
      ['12-25', 'Christmas Day'],
      ['12-27', 'Christmas Day (replacement)', ['KDH']],
    ],
    // BKPP 2027 calendar listed at the official portal, cross-checked against the 2027 MEF calendar.
    // Dates marked with an asterisk in the published calendar remain subject to confirmation.
    2027: [
      ['01-01', "New Year's Day", scope.newYear],
      ['01-06', 'Israk and Mikraj', scope.israk],
      ['01-14', negeriBirthday, ['NSN']],
      ['01-22', 'Thaipusam', scope.thaipusam],
      ['02-01', 'Federal Territory Day', scope.territories],
      ['02-06', 'Chinese New Year'],
      ['02-07', 'Chinese New Year (Day 2)'],
      ['02-08', 'Awal Ramadan', ['JHR', 'KDH'], true],
      ['02-08', 'Chinese New Year (replacement)', except('JHR', 'KDH')],
      ['02-09', 'Chinese New Year (replacement)', ['JHR']],
      ['02-20', 'Independence Declaration Day', ['MLK']],
      ['02-24', 'Nuzul Al-Quran', scope.nuzul],
      ['03-04', 'Installation of the Sultan of Terengganu', ['TRG']],
      ['03-10', aidilfitri, all, true],
      ['03-11', aidilfitri + ' (Day 2)', all, true],
      ['03-12', aidilfitri + ' (Day 3)', ['MLK'], true],
      ['03-23', "Sultan of Johor's Birthday", ['JHR']],
      ['03-26', 'Good Friday', ['SBH', 'SWK']],
      ['03-30', "Sabah Governor's Birthday", ['SBH']],
      ['04-26', "Sultan of Terengganu's Birthday", ['TRG']],
      ['05-01', 'Labour Day'],
      ['05-02', 'Labour Day (replacement)', scope.arafat],
      ['05-16', 'Arafat Day', scope.arafat, true],
      ['05-17', aidiladha, all, true],
      ['05-17', "Raja of Perlis's Birthday", ['PLS']],
      ['05-18', aidiladha + ' (Day 2)', scope.hajiSecondDay, true],
      ['05-20', 'Wesak Day'],
      ['05-22', 'Hari Hol Pahang', ['PHG']],
      ['05-30', 'Pesta Kaamatan', scope.kaamatan],
      ['05-31', 'Pesta Kaamatan (Day 2)', scope.kaamatan],
      ['06-01', 'Pesta Kaamatan (replacement)', scope.kaamatan],
      ['06-01', 'Gawai Dayak', ['SWK']],
      ['06-02', 'Gawai Dayak (Day 2)', ['SWK']],
      ['06-06', 'Awal Muharram'],
      ['06-07', agong],
      ['06-08', 'Awal Muharram (replacement)', scope.sunday],
      ['06-20', kedahBirthday, ['KDH']],
      ['07-07', 'George Town World Heritage City Day', ['PNG']],
      ['07-10', "Penang Governor's Birthday", ['PNG']],
      ['07-11', holJohor, ['JHR']],
      ['07-12', holJohor + ' (replacement)', ['JHR']],
      ['07-22', 'Sarawak Day', ['SWK']],
      ['07-30', "Sultan of Pahang's Birthday", ['PHG']],
      ['08-15', maulidur],
      ['08-16', maulidur + ' (replacement)', scope.sunday],
      ['08-24', "Melaka Governor's Birthday", ['MLK']],
      ['08-31', 'Merdeka Day'],
      ['09-16', 'Malaysia Day'],
      ['09-29', "Sultan of Kelantan's Birthday", ['KTN']],
      ['09-30', "Sultan of Kelantan's Birthday (Day 2)", ['KTN']],
      ['10-09', "Sarawak Governor's Birthday", ['SWK']],
      ['10-28', 'Deepavali', scope.deepavali, true],
      ['11-05', "Sultan of Perak's Birthday", ['PRK']],
      ['12-11', "Sultan of Selangor's Birthday", ['SGR']],
      ['12-24', 'Christmas Eve', ['SBH']],
      ['12-25', 'Christmas Day'],
      ['12-26', 'Christmas Day (replacement)', ['KTN']],
      ['12-26', 'Israk and Mikraj', scope.israk],
      ['12-27', 'Christmas Day (replacement)', ['TRG']],
      ['12-27', 'Israk and Mikraj (replacement)', ['NSN', 'PLS']],
    ],
  };
  const holidays = new Map();
  for (const [year, rows] of Object.entries(entries))
    for (const [day, name, applies = all, tentative = false] of rows) {
      const date = year + '-' + day;
      if (!holidays.has(date)) holidays.set(date, []);
      holidays.get(date).push({ name, applies, tentative });
    }
  const validRegion = region =>
    region === 'MY' || region === 'off' || Object.hasOwn(regions, region);
  function forDate(date, region = 'MY') {
    return (holidays.get(date) || []).flatMap(({ name, applies, tentative }) => {
      if (
        region === 'MY' ? applies !== all && applies !== scope.deepavali : !applies.includes(region)
      )
        return [];
      const notes = [];
      if (region === 'MY' && applies === scope.deepavali) notes.push('Except Sarawak');
      if (tentative) notes.push('Subject to official confirmation');
      return [{ name, note: notes.join(' · ') }];
    });
  }
  root.WorkHubMalaysiaHolidays = {
    forDate,
    source,
    years: Object.keys(entries),
    validRegion,
    regions: Object.freeze(regions),
  };
})(typeof window === 'undefined' ? globalThis : window);
