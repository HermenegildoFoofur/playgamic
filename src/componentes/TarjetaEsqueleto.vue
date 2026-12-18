<template>
  <article class="caja flex w-full flex-col" aria-busy="true">
    <span class="sr-only">{{ $t('Cargando…') }}</span>
    <div class="flex items-start justify-between gap-2">
      <div class="esqueleto h-6 w-2/3"></div>
      <div class="esqueleto h-5 w-16 rounded-full"></div>
    </div>
    <div class="esqueleto mt-2 h-4 w-3/5"></div>
    <div class="esqueleto mt-1.5 h-3.5 w-2/5"></div>
    <div class="mt-2 flex flex-wrap gap-1.5">
      <div class="esqueleto h-5 w-20 rounded-full"></div>
      <div class="esqueleto h-5 w-16 rounded-full"></div>
    </div>
    <div class="mt-3 flex flex-wrap items-center gap-1.5">
      <div class="esqueleto size-7 rounded-full"></div>
      <div class="esqueleto size-7 rounded-full"></div>
      <div class="esqueleto size-7 rounded-full"></div>
    </div>
  </article>
</template>
