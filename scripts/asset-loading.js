// Only the startup manifest/texture/metadata jobs use these helpers.
function localTransientAssetError(error) {
  const message=String(error?.message??'');
  // Pixi's ImageBitmap loaders retain the HTTP status in "url: 503 ...".
  const status=Number(error?.status??message.match(/:\s*(\d{3})(?:\s|$)/)?.[1]);
  if (status) return [408,429,500,502,503,504].includes(status);
  return /Failed to fetch|NetworkError|Network request failed|ERR_CONNECTION_(?:RESET|CLOSED)/i.test(message);
}

async function localAssetRetry(operation) {
  for (let attempt=0;attempt<3;attempt++) {
    try { return await operation(); }
    catch (error) {
      if (attempt===2||!localTransientAssetError(error)) throw error;
      await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));
    }
  }
}

async function localAssetJSON(url) {
  const response=await fetch(url);
  if (!response.ok) {
    const error=new Error(`Asset request failed: ${response.status} ${url}`);
    error.status=response.status;
    throw error;
  }
  return response.json();
}

function localAssetTasks() {
  const schedule=RA(8); // Reuse the preserved client's lazy-sheet queue.
  let failed;
  return operation=>(...args)=>schedule(async()=>{
    if (failed) throw failed;
    try {
      return await localAssetRetry(()=>{
        if (failed) throw failed;
        return operation(...args);
      });
    } catch (error) {
      failed??=error;
      throw error;
    }
  });
}
