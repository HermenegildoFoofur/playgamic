<template>
  <span class="pastilla flex w-full max-w-full flex-wrap items-center gap-1.5 !rounded-xl py-1 sm:w-auto">
    <span class="flex min-w-0 max-w-full shrink-0 items-center gap-1.5 break-words">
      <slot />
    </span>
    <span class="ml-auto flex shrink-0 items-center gap-1">
      <slot name="acciones" />
    </span>
  </span>
</template>
