#!/bin/bash
VERSION=0.5.3
docker build -t shopidentifyer:$VERSION .
# Ask for the sudo password up front, so the prompt isn't mixed into the pipeline's output
sudo -v
docker save shopidentifyer:$VERSION | sudo k3s ctr images import -
sed -i "s/image: shopidentifyer:.*/image: shopidentifyer:$VERSION/" k8s/deployment.yaml
kubectl apply -f k8s/deployment.yaml
kubectl -n shopidentifyer rollout status deploy/shopidentifyer
