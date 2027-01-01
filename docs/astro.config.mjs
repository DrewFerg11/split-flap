// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import mdx from '@astrojs/mdx';

// One URL controls every generated link, asset path, canonical URL and sitemap.
// The deploy workflow sets it to the branch preview's full URL before building.
const buildUrl = new URL(process.env.SITE_BUILD_URL || 'https://drewferg11.github.io/split-flap/');
const base = buildUrl.pathname.replace(/\/?$/, '/');
const preview = process.env.SPLIT_FLAP_PREVIEW === '1';

export default defineConfig({
  site: buildUrl.origin,
  base,
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'Split-flap',
      description: 'Build a modular split-flap display: printable parts, custom electronics, firmware, and applications.',
      favicon: '/favicon.svg',
      logo: { src: './src/assets/sf-icon.svg', alt: '' },
      disable404Route: true,
      customCss: ['./src/styles/extra.css'],
      components: {
        Hero: './src/overrides/Hero.astro',
        PageTitle: './src/overrides/PageTitle.astro',
        SocialIcons: './src/overrides/SocialIcons.astro',
        ThemeProvider: './src/overrides/ThemeProvider.astro',
        ThemeSelect: './src/overrides/ThemeSelect.astro',
      },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/DrewFerg11/split-flap' },
        { icon: 'discord', label: 'Discord', href: 'https://discord.gg/Bp3BUVTgJx' },
      ],
      head: [
        { tag: 'link', attrs: { rel: 'stylesheet', href: base + 'assets/fonts/fonts.css' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: base + 'assets/brand/apple-touch-icon.png' } },
        // The picture shown when a page is shared; link previews need its full address.
        { tag: 'meta', attrs: { property: 'og:image', content: new URL(base + 'assets/brand/link-preview.jpg', buildUrl).href } },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: 'SPLIT FLAP on split flaps, over the four parts of the project: hardware, boards, firmware and apps' } },
        ...(preview ? [{ tag: /** @type {'meta'} */ ('meta'), attrs: { name: 'robots', content: 'noindex, nofollow' } }] : []),
        // Visit counts for the published site only; previews would double-count pages.
        ...(preview ? [] : [{
          tag: /** @type {'script'} */ ('script'),
          attrs: { 'data-goatcounter': 'https://split-flap.goatcounter.com/count', async: true, src: base + 'assets/goatcounter/count.js' },
        }]),
      ],
      sidebar: [
        // The same areas, in the same order, as the home board (src/lib/sections.js).
        {
          label: 'Project',
          items: [
            { label: 'The project', slug: 'guide/overview' },
            { label: 'Why this project', slug: 'guide/why' },
          ],
        },
        {
          label: 'Hardware',
          items: [
            { label: 'Inside a module', slug: 'guide/module' },
            { label: 'Assemble a module', slug: 'guide/assemble' },
            { label: 'Plan a board', slug: 'guide/planner' },
          ],
        },
        { label: 'Boards', items: [{ label: 'Module and controllers', slug: 'guide/boards' }] },
        { label: 'Firmware', items: [{ label: 'Install the firmware', slug: 'guide/firmware' }] },
        {
          label: 'Apps',
          items: [
            { label: 'All demos', slug: 'demo' },
            // Starlight adds Astro's base to sidebar links; prefixing base here would duplicate it.
            { label: 'Premier League', link: '/demo/premier-league/' },
          ],
        },
        // Whole displays: in the menus, not on the home board.
        { label: 'Builds', items: [{ label: 'Premier League board', slug: 'guide/premier-league-board' }] },
      ],
    }),
    mdx(),
  ],
});
