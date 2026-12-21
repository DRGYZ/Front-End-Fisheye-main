export function projectBrief(recipient, fields, titles) {
  const name = [fields.firstName, fields.lastName].map(value => value.trim()).join(' ');
  return [
    'Projet pour ' + recipient,
    name + ' · ' + fields.email.trim(),
    '',
    fields.message.trim(),
    ...(titles.length ? ['', 'Références', ...titles.map(title => '• ' + title)] : []),
  ].join('\n');
}
