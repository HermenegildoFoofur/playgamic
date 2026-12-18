<template>
  <section class="pila-ancha" aria-busy="true">
    <span class="sr-only">{{ $t('Cargando…') }}</span>
    <div class="esqueleto h-4 w-44"></div>

    <article class="caja">
      <div class="esqueleto h-8 w-3/4 sm:w-1/2"></div>
      <div class="esqueleto mt-3 h-4 w-48"></div>
      <div class="esqueleto mt-2 h-4 w-2/3"></div>
      <div class="mt-3 flex flex-wrap gap-1.5">
        <div class="esqueleto h-6 w-24 rounded-full"></div>
        <div class="esqueleto h-6 w-20 rounded-full"></div>
        <div class="esqueleto h-6 w-16 rounded-full"></div>
      </div>
      <div class="esqueleto mt-4 h-9 w-52"></div>
      <div class="esqueleto mt-3 h-4 w-40"></div>
    </article>

    <article class="caja">
      <div class="esqueleto h-6 w-48"></div>
      <div class="mt-3 flex flex-wrap gap-2">
        <div v-for="n in 4" :key="'p' + n" class="esqueleto h-10 w-28 rounded-full"></div>
      </div>
      <div class="esqueleto mt-4 h-10 w-40"></div>
    </article>

    <article class="caja">
      <div class="esqueleto h-6 w-44"></div>
      <div class="mt-3 flex gap-2">
        <div class="esqueleto size-7 shrink-0 rounded-full"></div>
        <div class="w-full max-w-[80%]">
          <div class="esqueleto h-3 w-24"></div>
          <div class="esqueleto mt-1.5 h-10 w-44 max-w-full"></div>
        </div>
      </div>
      <div class="esqueleto mt-3 h-10 w-full"></div>
    </article>
  </section>
</template>
