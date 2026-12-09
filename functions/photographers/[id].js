import { renderListing } from '../_lib/seo.js';
export const onRequestGet = (context) => renderListing(context, 'photographers', context.params.id, '/photographers/' + encodeURIComponent(context.params.id));
