import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createVideenMcpServer } from './videenMcp';

async function main() {
  const server = createVideenMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Videen MCP stdio server ready.');
}

main().catch((err) => {
  console.error('Failed to start Videen MCP stdio server:', err);
  process.exit(1);
});
