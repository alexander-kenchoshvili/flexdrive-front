import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url);
const vue=require('vue'),ts=require('typescript');
const {parse,compileScript}=require('@vue/compiler-sfc');
const {renderToString}=require('@vue/server-renderer');
const {createHead,renderSSRHead}=await import(pathToFileURL(require.resolve('@unhead/vue/server')));
const swiper=await import('swiper/vue');
const swiperModules=await import('swiper/modules');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const execute=(source,mocks={},globals=vue)=>new Function('require','exports',...Object.keys(globals),
  ts.transpileModule(source.replaceAll('import.meta.dev','false'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText+';return exports;')(
    name=>mocks[name]??catalogLocaleModules[name]??require(name),{},...Object.values(globals));
const heroUtils=execute(read('app/utils/hero.ts'));
const russianPreview=execute(read('app/utils/russianHeroPreview.ts'));
function component(name,mocks={}){
  const {descriptor}=parse(read('app/components/SmartComponents/HeroSection/'+name+'.vue'));
  return execute(compileScript(descriptor,{id:name,inlineTemplate:true}).content,{
    '~/assets/fonts/NotoSansGeorgian-ExtraBold.woff2?url':{default:'/title.woff2'},
    '~/composables/helpers':{sanitizeText:v=>v?.trim()||''},
    '~/utils/hero':heroUtils,'~/utils/russianHeroPreview':russianPreview,'swiper/vue':swiper,'swiper/modules':swiperModules,'swiper/css':{},...mocks,
  }, {...vue, useHead: () => {}, useRoute: () => ({ path: '/' })}).default;
}
const legacy=component('HeroLegacySlide');
const catalog=component('HeroCatalogSlide');
const hero=component('HeroSection',{'./HeroLegacySlide.vue':{default:legacy},'./HeroCatalogSlide.vue':{default:catalog}});
const data={title:'შეიძინე განვადებით',subtitle:'არსებული აღწერა',buttonText:'ყველა პროდუქტი',image:{desktop:'/old-desktop.webp',tablet:'/old-tablet.webp',mobile:'/old-mobile.webp'}};
const slide={id:1,title:'შეარჩიე ნაწილი შენი ავტომობილისთვის',subtitle:'მოძებნე მარკის მიხედვით.',buttonText:'მოძებნე ნაწილი',buttonUrl:'/catalog',image:{desktop:'/new-desktop.webp',tablet:'/new-tablet.webp',mobile:'/new-mobile.webp'}};
async function render(c,props,picture){
  const app=vue.createSSRApp(c,props);
  app.component('BasePicture',picture??{props:['data','alt','lazy','fetchpriority'],setup:(p)=>()=>vue.h('img',{src:p.data.desktop,alt:p.alt,loading:p.lazy?'lazy':'eager',fetchpriority:p.fetchpriority})});
  app.component('BaseButton',{props:['to'],setup:(p,{slots})=>()=>vue.h('a',{href:p.to},slots.default?.())});
  return renderToString(app);
}
test('legacy CMS without extra slides retains the original server-rendered banner',async()=>{
  assert.equal(await render(hero,{data}),await render(legacy,{data}));
});
test('two real Swiper slides render on the server with one H1 and existing financing',async()=>{
  const html=await render(hero,{data:{...data,slides:[slide]}});
  assert.equal((html.match(/<h1\b/g)||[]).length,1);
  assert.equal((html.match(/<h2\b/g)||[]).length,1);
  assert.match(html,/შეიძინე/);assert.match(html,/განვადებით/);
  assert.match(html,/credo-ge\.svg/);assert.match(html,/dayavi\.svg/);
  assert.match(html,/loading="eager" fetchpriority="high"/);
  assert.match(html,/loading="lazy" fetchpriority="low"/);
  assert.match(html,/href="\/catalog"/);
  assert.equal((html.match(/<button\b/g)||[]).length,2);
  assert.match(html,/aria-label="განვადება — ბანერი 1"/);
  assert.match(html,/aria-label="ავტონაწილები — ბანერი 2"/);
  assert.doesNotMatch(html,/წინა ბანერი|შემდეგი ბანერი|ავტომატური ცვლის/);
  assert.match(html,/aria-hidden="true"/);assert.match(html,/ inert/);
});
test('Russian preview renders both existing slides with Russian copy and catalog links in Russian', async () => {
  const preview = component('HeroSection', {
    './HeroLegacySlide.vue': {default: legacy},
    './HeroCatalogSlide.vue': {default: catalog},
    '~/utils/russianHeroPreview': {...russianPreview, heroPreviewLocale: () => 'ru'},
  });
  const copy = {title:'Интернет-магазин автозапчастей', subtitle:'Поиск по автомобилю', buttonText:'Все товары'};
  const second = {title:'Подберите запчасть для своего автомобиля', subtitle:'Поиск по марке', buttonText:'Найти запчасть'};
  const html = await render(preview, {data: {...data, translations:{ru:copy}, slides:[{...slide, translations:{ru:second}}]}});
  assert.match(html, /lang="ru"/);
  assert.match(html, /Интернет-магазин автозапчастей/);
  assert.match(html, /Подберите запчасть для своего автомобиля/);
  assert.match(html, /Выберите баннер/);
  assert.match(html, /href="\/ru\/catalog"/);
  assert.match(html, /old-desktop\.webp/);
  assert.match(html, /new-desktop\.webp/);
  assert.doesNotMatch(html, /[ა-ჰ]/u);
});

test('hero CTA keeps internal paths and rejects external and malformed destinations',()=>{
  for(const url of ['/catalog','/catalog?category=lights','/installments']) assert.equal(heroUtils.heroDestination(url),url);
  for(const url of [null,'','//evil.test','/%2Fevil.test','/%5cevil','https://evil.test','javascript:alert(1)','/%zz','/\nevil']) assert.equal(heroUtils.heroDestination(url),'/catalog');
});
test('the second banner contains no duplicated financing panel or unsafe CTA',async()=>{
  const html=await render(catalog,{slide:{...slide,buttonUrl:'//outside.test'}});
  assert.doesNotMatch(html,/credo|dayavi|<h1\b|outside\.test/);
  assert.match(html,/href="\/catalog"/);
});

test('SSR preloads the first banner mobile source only and uses the same URL as its picture',async()=>{
  const media=execute(read('app/composables/media/useCloudinaryImage.ts'));
  const pictureSource=read('app/components/common/BasePicture.vue');
  const {descriptor}=parse(pictureSource);
  const head=createHead({disableDefaults:true});
  const picture=execute(compileScript(descriptor,{id:'picture-preload',inlineTemplate:true}).content,{
    '~/composables/media/useCloudinaryImage':media,
  },{
    ...vue,useRuntimeConfig:()=>({public:{}}),useHead:input=>head.push(input()),
  }).default;
  const source='https://res.cloudinary.com/demo/image/upload/v1/hero.webp';
  const markup=await render(hero,{data:{...data,image:{desktop:source},slides:[slide]}},picture);
  const {headTags}=await renderSSRHead(head);
  const expected=media.buildOptimizedCloudinaryUrl(source,640);
  const preload=/<link\b[^>]*rel="preload"[^>]*>/g;
  const links=headTags.match(preload)||[];
  assert.equal(links.length,1);
  assert.ok(links[0].includes('href="'+expected+'"'));
  assert.match(links[0],/media="\(max-width: 767px\)"/);
  assert.match(links[0],/fetchpriority="high"/);
  assert.ok(markup.includes('<source srcset="'+expected+'" media="(max-width: 767px)">'));
  assert.doesNotMatch(headTags,/new-mobile\.webp|w_1440/);
});
