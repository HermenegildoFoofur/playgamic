<template>
  <span class="pastilla flex w-full max-w-full flex-wrap items-center gap-1.5 !rounded-xl py-1 sm:w-auto">
    <span class="flex w-full min-w-0 items-center gap-1.5 break-words sm:w-auto sm:shrink-0">
      <slot />
    </span>
    <span class="ml-auto flex shrink-0 items-center gap-1">
      <slot name="acciones" />
    </span>
  </span>
</template>
