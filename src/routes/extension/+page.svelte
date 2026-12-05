<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<h1 class="mb-2 font-serif text-2xl font-semibold">Extension and Claude</h1>
<p class="mb-6 text-stone-700">
	The extension sends the page you're reading (or a whole series, issue or book, when a recipe knows
	the site) to your e-reader. It works in Firefox, Zen and Chrome-based browsers. See
	<code>extension/README.md</code> in the repository to install it.
</p>
<p class="mb-6 text-stone-700">
	The same token connects Claude: share a link in a chat and ask Claude to send it to your Kindle.
	Anyone with the connector URL can send books to your devices, so revoke the token if it leaks.
</p>

{#if form?.token}
	<div class="mb-6 space-y-2 rounded border border-green-300 bg-green-50 p-3">
		<p>Paste these into the extension's settings. The token is shown only once.</p>
		<p class="text-sm">Server: <code class="select-all">{page.url.origin}</code></p>
		<p class="text-sm">Token: <code class="break-all select-all">{form.token}</code></p>
		<p class="text-sm">
			Claude connector URL (Settings → Connectors → Add custom connector):
			<code class="break-all select-all">{page.url.origin}/mcp/{form.token}</code>
		</p>
	</div>
{/if}

<form
	method="POST"
	action="?/create"
	use:enhance
	class="mb-8 flex flex-wrap items-end gap-2 rounded border border-stone-200 bg-white p-4"
>
	<label class="block flex-1">
		<span class="text-sm text-stone-600">Name</span>
		<input
			name="name"
			placeholder="Zen on my laptop"
			class="mt-1 w-full rounded border border-stone-300 px-3 py-2"
		/>
	</label>
	<button class="rounded bg-stone-900 px-4 py-2 text-white">Create token</button>
</form>

{#if data.tokens.length}
	<ul class="divide-y divide-stone-200 rounded border border-stone-200 bg-white">
		{#each data.tokens as token (token.id)}
			<li class="flex flex-wrap items-center gap-3 p-3 text-sm">
				<span class="flex-1 font-medium">{token.name}</span>
				<span class="text-stone-500">
					{token.lastUsedAt ? `Used ${token.lastUsedAt.toLocaleString()}` : 'Never used'}
				</span>
				<form method="POST" action="?/revoke" use:enhance>
					<input type="hidden" name="id" value={token.id} />
					<button class="text-red-700">Revoke</button>
				</form>
			</li>
		{/each}
	</ul>
{/if}
