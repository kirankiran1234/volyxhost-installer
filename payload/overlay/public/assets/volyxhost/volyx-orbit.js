/* Presentation-only enhancement; never changes API calls or server state. */
(() => {
 'use strict';
 function enhance() {
  const dashboard = document.querySelector('.vh-dashboard');
  if (!dashboard) return;
  if (!dashboard.querySelector('.orbit-heading')) {
   const header = document.createElement('header');
   header.className = 'orbit-heading';
   header.innerHTML = '<small>VOLYXHOST / CONTROL PANEL</small><h1>Your infrastructure.</h1><p>Your servers, ready when you are.</p>';
   dashboard.prepend(header);
  }
  const list = dashboard.querySelector('.vh-server-list');
  if (!list) return;
  let search = dashboard.querySelector('.orbit-search');
  if (!search) {
   search = document.createElement('input');
   search.type = 'search'; search.className = 'orbit-search';
   search.placeholder = 'Search servers on this page…';
   search.setAttribute('aria-label', 'Search servers on this page');
   list.before(search);
   search.addEventListener('input', filter);
  }
  function filter() {
   const q = search.value.trim().toLowerCase();
   list.querySelectorAll('.vh-server-row').forEach(row => {
    row.classList.toggle('orbit-filtered', !row.textContent.toLowerCase().includes(q));
   });
  }
  filter();
 }
 let pending = false;
 const observer = new MutationObserver(() => {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; enhance(); });
 });
 observer.observe(document.body, {childList:true,subtree:true});
 enhance();
})();
