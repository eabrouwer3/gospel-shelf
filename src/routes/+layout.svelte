<script lang="ts">
	import './layout.css';
	import { resolve } from '$app/paths';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Gospel Shelf</title>
</svelte:head>

<div class="min-h-screen bg-stone-50 text-stone-900">
	<header class="border-b border-stone-200 bg-white">
		<nav class="mx-auto flex max-w-3xl items-center gap-6 px-4 py-3">
			<a href={resolve('/')} class="font-serif text-lg font-semibold">Gospel Shelf</a>
			{#if data.user}
				<a href={resolve('/catalog')} class="text-stone-600 hover:text-stone-900">Catalog</a>
				<a href={resolve('/devices')} class="text-stone-600 hover:text-stone-900">Devices</a>
				<a href={resolve('/subscriptions')} class="text-stone-600 hover:text-stone-900">Feeds</a>
				<a href={resolve('/extension')} class="text-stone-600 hover:text-stone-900">Extension</a>
				<form method="POST" action="/sign-out" class="ml-auto">
					<button class="text-sm text-stone-500 hover:text-stone-900">Sign out</button>
				</form>
			{/if}
		</nav>
	</header>
	<main class="mx-auto max-w-3xl px-4 py-8">
		{@render children()}
	</main>
</div>
