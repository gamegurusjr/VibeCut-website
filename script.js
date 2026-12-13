/* VibeCut website — shared scripts */
(function () {
  'use strict';
  const $$ = (s) => document.querySelectorAll(s);
  const $ = (s) => document.querySelector(s);

  /* ---- mobile nav ---- */
  const burger = $('#burger'), navLinks = $('#navLinks');
  if (burger && navLinks) {
    burger.addEventListener('click', () => {
      const open = navLinks.classList.toggle('open');
      burger.textContent = open ? '✕' : '☰';
    });
    navLinks.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
      navLinks.classList.remove('open');
      burger.textContent = '☰';
    }));
  }

  /* ---- active nav link (works on file:// and subpaths) ---- */
  const here = (location.pathname.split('/').pop() || 'index.html');
  $$('.nav-links a').forEach((a) => {
    const f = (a.getAttribute('href') || '').split('/').pop();
    if (f === here || (here === '' && f === 'index.html')) a.classList.add('active');
  });

  /* ---- showcase tabs ---- */
  const tabs = $$('.showcase-tabs button');
  const cap = $('#showcaseCap'), shotImg = $('#showcaseImg');
  if (tabs.length && shotImg) {
    tabs.forEach((btn) => btn.addEventListener('click', () => {
      if (btn.classList.contains('on')) return;
      tabs.forEach((b) => b.classList.remove('on'));
      btn.classList.add('on');
      shotImg.src = btn.dataset.img;
      if (cap) cap.innerHTML = btn.dataset.cap || '';
    }));
  }

  /* ---- FAQ accordion ---- */
  function setFaq(item, open) {
    const a = item.querySelector('.faq-a');
    item.classList.toggle('open', open);
    if (a) a.style.maxHeight = open ? a.scrollHeight + 'px' : '0px';
  }
  $$('.faq-item').forEach((item, i) => {
    const q = item.querySelector('.faq-q');
    if (!q) return;
    if (i === 0) setFaq(item, true);
    q.addEventListener('click', () => {
      const wasOpen = item.classList.contains('open');
      $$('.faq-item.open').forEach((o) => setFaq(o, false));
      if (!wasOpen) setFaq(item, true);
    });
  });

  /* ---- footer year ---- */
  const yr = $('#year');
  if (yr) yr.textContent = new Date().getFullYear();
})();
