// Rebuild links from catalogue IDs only, without incoming search or fragment.
function portfolioLink(work, pageUrl) {
  const link = new URL('photographer.html', pageUrl);
  link.searchParams.set('id', work.photographerId);
  return link;
}

export function workLink(work, pageUrl) {
  const link = portfolioLink(work, pageUrl);
  link.searchParams.set('oeuvre', work.id);
  return link.href;
}

export function restoreReferences(value, portfolio) {
  const byId = new Map(portfolio.map(item => [String(item.id), item]));
  return [...new Set(value.split(','))].map(id => byId.get(id)).filter(Boolean);
}

export function selectionLink(works, pageUrl) {
  if (!works.length) return '';
  const link = portfolioLink(works[0], pageUrl);
  link.searchParams.set('references', works.map(work => work.id).join(','));
  return link.href;
}

export function projectBrief(recipient, fields, works, pageUrl) {
  const references = works.map(work => '• ' + work.title + '\n  ' + workLink(work, pageUrl));
  if (works.length > 1) {
    references.unshift('Revoir la sélection complète', selectionLink(works, pageUrl), '');
  }
  const name = [fields.firstName, fields.lastName].map(value => value.trim()).join(' ');
  return [
    'Projet pour ' + recipient,
    name + ' · ' + fields.email.trim(),
    '',
    fields.message.trim(),
    ...(references.length ? ['', 'Références', ...references] : []),
  ].join('\n');
}
