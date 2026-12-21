export function projectBrief(recipient, fields, works, pageUrl) {
  const references = works.map(work => {
    // Rebuild links from catalogue IDs only. Omit incoming query parameters and fragments.
    const link = new URL('photographer.html', pageUrl);
    link.searchParams.set('id', work.photographerId);
    link.searchParams.set('oeuvre', work.id);
    return '• ' + work.title + '\n  ' + link.href;
  });
  const name = [fields.firstName, fields.lastName].map(value => value.trim()).join(' ');
  return [
    'Projet pour ' + recipient,
    name + ' · ' + fields.email.trim(),
    '',
    fields.message.trim(),
    ...(references.length ? ['', 'Références', ...references] : []),
  ].join('\n');
}
