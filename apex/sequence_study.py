"""Development-only test of gating and optimisation on short lap histories."""
import json
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch import nn

from apex.benchmark import load
from apex.forecast import FEATURES, metrics
from apex.neural import tensors


class Sequence(nn.Module):
    def __init__(self, cell):
        super().__init__()
        self.cell = cell(1,32,batch_first=True)
        self.head = nn.Linear(33,1)
        nn.init.zeros_(self.head.weight)
        nn.init.zeros_(self.head.bias)

    def forward(self,x,sequence):
        output,_ = self.cell(sequence)
        return self.head(torch.cat([output[:,-1],x[:,:1]],1)).squeeze(-1)


def trial(cell,optimizer,decay,train,val,last,target):
    torch.manual_seed(42)
    model = Sequence(cell)
    opt = optimizer(model.parameters(),lr=.001,weight_decay=decay)
    loss = nn.SmoothL1Loss()
    rng = torch.Generator().manual_seed(42)
    history = []
    for epoch in range(20):
        model.train()
        total = 0.
        for ids in torch.randperm(len(train[0]),generator=rng).split(256):
            opt.zero_grad()
            error = loss(model(train[0][ids],train[1][ids]),train[2][ids])
            error.backward()
            opt.step()
            total += error.item()*len(ids)
        model.eval()
        with torch.no_grad():
            pred = last + model(*val[:2]).numpy()
        history.append(dict(epoch=epoch+1,train_loss=total/len(train[0]),**metrics(target,pred)))
    return dict(cell=cell.__name__,optimizer=optimizer.__name__,weight_decay=decay,
                final=history[-1],history=history)


def run():
    torch.set_num_threads(1)
    cfg = json.loads(Path("configs/screened_v1.json").read_text())
    frames = []
    for key in cfg["development"]:
        path,sha = cfg["sources"][str(key)]
        _,f,_ = load(Path(path),key,sha)
        if len(f):
            frames.append(f)
    train,val = pd.concat(frames[:-2]),pd.concat(frames[-2:])
    x = train[FEATURES].to_numpy(dtype=np.float32)
    mean,scale = x.mean(0),x.std(0)
    scale[scale==0] = 1
    inputs = tensors(train,mean,scale), tensors(val,mean,scale), val.last_lap.to_numpy(),val.target
    trials = [trial(cell,torch.optim.Adam,0.,*inputs) for cell in (nn.RNN,nn.LSTM,nn.GRU)]
    trials += [trial(nn.GRU,opt,decay,*inputs) for opt,decay in
               [(torch.optim.SGD,0.),(torch.optim.Adam,.01)]]
    return dict(scope="Development only. Fixed 20 epochs, seed 42, learning rate 0.001. No test selection.",
                train=train.session_key.unique().tolist(),validation=val.session_key.unique().tolist(),
                persistence=metrics(val.target,val.last_lap),trials=trials)


if __name__ == "__main__":
    print(json.dumps(run(),indent=2,allow_nan=False))
