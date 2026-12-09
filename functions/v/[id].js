import { renderListing } from '../_lib/seo.js';
export const onRequestGet = (context) => renderListing(context, 'venues', context.params.id, '/venues/' + encodeURIComponent(context.params.id));
